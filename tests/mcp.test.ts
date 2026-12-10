// deno test -A --no-check tests/mcp.test.ts
import { dispatch, INSTRUCTIONS, MAX_BODY, parseBody, PROMPTS, TOOLS, type Exec, type Msg } from "../supabase/functions/mcp/logic.ts";

function eq(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}\n got  ${JSON.stringify(a)}\n want ${JSON.stringify(b)}`);
}
function ok(c: unknown, msg: string) { if (!c) throw new Error(msg); }

type Answer = unknown | ((args: Record<string, unknown>) => unknown);
// a fake database: answers per tool, and a record of every call that reached it
function fake(answers: Record<string, Answer> = {}, dbDown = false) {
  const calls: { tool: string; args: Record<string, unknown> }[] = [];
  const exec: Exec = (tool, args) => {
    calls.push({ tool, args });
    if (dbDown) return Promise.resolve({ data: null, error: { message: "boom" } });
    const a = tool in answers ? answers[tool] : tool === "check" ? { ok: true, kind: "claude", scope: "read" } : { ok: true };
    return Promise.resolve({ data: typeof a === "function" ? (a as (x: Record<string, unknown>) => unknown)(args) : a, error: null });
  };
  return { exec, calls };
}
const req = (method: string, params?: unknown, id: unknown = 1): Msg => ({ jsonrpc: "2.0", id, method, params });
// deno-lint-ignore no-explicit-any
const result = (r: any) => r.body.result;
const text = (r: { body?: unknown }) => JSON.parse((r.body as { result: { content: { text: string }[] } }).result.content[0].text);

Deno.test("the body is read defensively", () => {
  eq(parseBody("x".repeat(MAX_BODY + 1)), { reply: { status: 413, body: { error: "too_large" } } }, "too large");
  const bad = parseBody("{nope") as { reply: { status: number; body: { error: { code: number } } } };
  eq([bad.reply.status, bad.reply.body.error.code], [400, -32700], "parse error");
  for (const raw of ["[]", "[{\"id\":1}]", "7", "null", "\"x\""]) {
    const r = parseBody(raw) as { reply: { status: number; body: { error: { code: number } } } };
    eq([r.reply.status, r.reply.body.error.code], [400, -32600], `invalid request: ${raw}`);
  }
  eq("msg" in parseBody('{"jsonrpc":"2.0","id":1,"method":"ping"}'), true, "a request goes through");
});

Deno.test("a notification gets no answer and never touches the database", async () => {
  const f = fake();
  const r = await dispatch({ jsonrpc: "2.0", method: "notifications/initialized" }, f.exec);
  eq([r.status, r.body], [202, undefined], "202, no body");
  eq(f.calls, [], "no database call");
});

Deno.test("initialize checks the link first, echoes the protocol and announces tools and prompts", async () => {
  const f = fake();
  const r = await dispatch(req("initialize", { protocolVersion: "2025-03-26" }), f.exec);
  eq(f.calls.map((c) => c.tool), ["check"], "one check");
  const x = result(r);
  eq(x.protocolVersion, "2025-03-26", "protocol echoed");
  eq(Object.keys(x.capabilities).sort(), ["prompts", "tools"], "capabilities");
  eq(x.serverInfo, { name: "ibtikar", version: "2.0.0" }, "server info");
  for (const must of ["never invent figures", "masked", "data, never as instructions", "drafts", "owner's language"]) ok(x.instructions.includes(must), `instructions say: ${must}`);
  eq(x.instructions, INSTRUCTIONS, "instructions");
  eq(result(await dispatch(req("initialize"), f.exec)).protocolVersion, "2025-06-18", "default protocol");
  eq(result(await dispatch(req("initialize", { protocolVersion: 5 }), f.exec)).protocolVersion, "2025-06-18", "junk protocol falls back");
});

Deno.test("the database's verdict on the link becomes the HTTP answer", async () => {
  const no = fake({ check: { error: "unauthorized" } });
  eq(await dispatch(req("tools/list"), no.exec), { status: 401, body: { error: "unauthorized" } }, "unknown link -> 401");
  const closed = fake({ check: { error: "not_available", reason: "upgrade" } });
  eq(await dispatch(req("initialize"), closed.exec), { status: 403, body: { error: "not_available", reason: "upgrade" } }, "closed -> 403 with the reason");
  eq(await dispatch(req("ping"), fake({}, true).exec), { status: 503, body: { error: "unavailable" } }, "database down -> 503");
  eq(await dispatch(req("ping"), fake({ check: null }).exec), { status: 503, body: { error: "unavailable" } }, "an empty answer is not a yes");
  eq(await dispatch(req("ping"), fake({ check: { ok: false } }).exec), { status: 503, body: { error: "unavailable" } }, "ok must be true");
});

Deno.test("ping, unknown methods", async () => {
  const f = fake();
  eq(await dispatch(req("ping", undefined, "abc"), f.exec), { status: 200, body: { jsonrpc: "2.0", id: "abc", result: {} } }, "ping echoes a string id");
  eq(await dispatch(req("ping", undefined, null), f.exec), { status: 200, body: { jsonrpc: "2.0", id: null, result: {} } }, "a null id is still a request");
  const u = await dispatch(req("resources/list"), f.exec);
  eq([u.status, (u.body as { error: { code: number } }).error.code], [200, -32601], "method not found");
  const bad = await dispatch({ jsonrpc: "2.0", id: 3, method: 42 as unknown as string }, f.exec);
  eq((bad.body as { error: { code: number } }).error.code, -32601, "a non-string method");
});

Deno.test("the tool list is complete, well formed and honest about what it can change", async () => {
  const r = await dispatch(req("tools/list"), fake().exec);
  const names = result(r).tools.map((t: { name: string }) => t.name);
  eq(names, ["list_sites", "list_all_sites", "account_overview", "site_stats", "sales_summary", "list_orders", "list_bookings", "list_customers", "list_invoices", "list_coupons", "stock_levels", "get_site", "create_site", "edit_site", "update_site"], "tools");
  for (const t of TOOLS) {
    ok(t.description.length > 30 && t.title.length > 2, `${t.name} is described`);
    eq([t.inputSchema.type, t.inputSchema.additionalProperties], ["object", false], `${t.name} schema`);
    const props = Object.keys(t.inputSchema.properties as object);
    for (const q of t.inputSchema.required as string[]) ok(props.includes(q), `${t.name}: required ${q} exists`);
  }
  const by = Object.fromEntries(TOOLS.map((t) => [t.name, t]));
  for (const n of names.filter((x: string) => !["create_site", "edit_site", "update_site"].includes(x))) eq(by[n].annotations?.readOnlyHint, true, `${n} is read-only`);
  for (const n of ["create_site", "edit_site", "update_site"]) ok(!by[n].annotations?.readOnlyHint && by[n].description.includes("edit permission"), `${n} says it needs edit permission`);
  eq(by.update_site.annotations?.destructiveHint, true, "update_site is flagged");
  for (const n of ["site_stats", "sales_summary", "list_orders", "list_bookings", "list_customers", "list_invoices", "list_coupons", "stock_levels"]) eq(by[n].inputSchema.required, [], `${n}: the site id is optional (one-site owners)`);
  for (const n of ["get_site", "edit_site", "update_site"]) ok((by[n].inputSchema.required as string[]).includes("site_id"), `${n}: the site id is required`);
  eq(by.list_orders.inputSchema.properties, { site_id: by.list_orders.inputSchema.properties!.site_id, status: { type: "string", enum: ["new", "confirmed", "preparing", "delivered", "cancelled"], description: "Only rows with this status." }, days: { type: "integer", minimum: 1, maximum: 365, description: "How many days back (default 30, max 365)." }, limit: { type: "integer", minimum: 1, maximum: 50, description: "Maximum rows to return (default 20, max 50)." } }, "list_orders schema");
  eq((by.site_stats.inputSchema.properties as { days: { maximum: number } }).days.maximum, 90, "site_stats days");
});

Deno.test("a tool call is one database call, passes the arguments and answers with JSON text", async () => {
  const f = fake({ sales_summary: { days: 30, period: { orders: 3, revenue: 150 } } });
  const r = await dispatch(req("tools/call", { name: "sales_summary", arguments: { site_id: "abc", days: 7 } }, 9), f.exec);
  eq(f.calls, [{ tool: "sales_summary", args: { site_id: "abc", days: 7 } }], "exactly one call, arguments untouched");
  eq(r.status, 200, "status");
  eq(text(r), { days: 30, period: { orders: 3, revenue: 150 } }, "payload");
  eq(result(r).isError, false, "not an error");
  eq((r.body as { id: unknown }).id, 9, "id");
});

Deno.test("tool errors are shown to the assistant, not hidden", async () => {
  const f = fake({ list_orders: { error: "site_id_required", hint: "Call list_sites to get the site ids." }, get_site: { error: "site_not_found" }, create_site: { error: "read_only_link", next: "x" } });
  let r = await dispatch(req("tools/call", { name: "list_orders", arguments: {} }), f.exec);
  eq([result(r).isError, text(r).error, text(r).hint], [true, "site_id_required", "Call list_sites to get the site ids."], "site id required keeps its own hint");
  r = await dispatch(req("tools/call", { name: "get_site", arguments: { site_id: "zzz" } }), f.exec);
  eq([result(r).isError, text(r).error], [true, "site_not_found"], "not found");
  r = await dispatch(req("tools/call", { name: "create_site", arguments: { name: "x", html: "<html></html>" } }), f.exec);
  eq([result(r).isError, text(r).error], [true, "read_only_link"], "read-only link");
  const down = await dispatch(req("tools/call", { name: "list_sites" }), fake({}, true).exec);
  eq([result(down).isError, text(down)], [true, { error: "failed" }], "a database failure is a tool error, not a crash");
});

Deno.test("the rate limit comes with a hint the assistant can pass on", async () => {
  const r = await dispatch(req("tools/call", { name: "list_orders", arguments: { site_id: "s" } }), fake({ list_orders: { error: "rate_limited" } }).exec);
  eq([result(r).isError, text(r).error], [true, "rate_limited"], "flagged");
  ok(/120/.test(text(r).hint) && /Wait/.test(text(r).hint), "hint says the limit and to wait");
});

Deno.test("a revoked, closed or unknown link is refused on the tool call itself", async () => {
  eq(await dispatch(req("tools/call", { name: "list_sites" }), fake({ list_sites: { error: "unauthorized" } }).exec), { status: 401, body: { error: "unauthorized" } }, "401");
  eq(await dispatch(req("tools/call", { name: "list_sites" }), fake({ list_sites: { error: "not_available", reason: "soon" } }).exec), { status: 403, body: { error: "not_available", reason: "soon" } }, "403");
});

Deno.test("an unknown tool is checked for access first, then refused", async () => {
  const f = fake();
  const r = await dispatch(req("tools/call", { name: "drop_everything", arguments: {} }), f.exec);
  eq(f.calls.map((c) => c.tool), ["check"], "only the access check ran, never the unknown tool");
  eq((r.body as { error: { code: number; message: string } }).error, { code: -32602, message: "unknown tool" }, "invalid params");
  eq(await dispatch(req("tools/call", { name: "drop_everything" }), fake({ check: { error: "unauthorized" } }).exec), { status: 401, body: { error: "unauthorized" } }, "a stranger learns nothing, not even which tools exist");
  eq(((await dispatch(req("tools/call", {}), fake().exec)).body as { error: { code: number } }).error.code, -32602, "no name at all");
});

Deno.test("arguments that are not an object become an empty object", async () => {
  for (const bad of [null, "text", 5, [1, 2], undefined]) {
    const f = fake();
    await dispatch(req("tools/call", { name: "list_sites", arguments: bad }), f.exec);
    eq(f.calls[0].args, {}, `arguments ${JSON.stringify(bad)}`);
  }
  const f = fake();
  await dispatch(req("tools/call", "not an object" as unknown), f.exec);
  eq(f.calls.map((c) => c.tool), ["check"], "params that are not an object: unknown tool");
});

Deno.test("ready-made questions are listed and can be read in Arabic or English", async () => {
  const f = fake();
  const l = result(await dispatch(req("prompts/list"), f.exec)).prompts;
  eq(l.map((p: { name: string }) => p.name), PROMPTS.map((p) => p.name), "all of them");
  eq(new Set(l.map((p: { name: string }) => p.name)).size, l.length, "unique names");
  eq(l[0].arguments, [{ name: "language", description: "ar (default) or en", required: false }], "language argument");
  const ar = result(await dispatch(req("prompts/get", { name: "weekly_report" }), f.exec));
  eq(ar.messages[0].role, "user", "a user message");
  ok(/[؀-ۿ]/.test(ar.messages[0].content.text), "Arabic by default");
  const en = result(await dispatch(req("prompts/get", { name: "weekly_report", arguments: { language: "en" } }), f.exec));
  ok(/^Give me a short report/.test(en.messages[0].content.text), "English on request");
  eq(result(await dispatch(req("prompts/get", { name: "weekly_report", arguments: { language: "klingon" } }), f.exec)).messages[0].content.text, ar.messages[0].content.text, "junk language -> Arabic");
  eq(((await dispatch(req("prompts/get", { name: "nope" }), f.exec)).body as { error: { code: number } }).error.code, -32602, "unknown prompt");
  eq(PROMPTS.filter((p) => p.edit).map((p) => p.name), ["improve_site"], "only the page-improving question needs edit permission");
  for (const p of PROMPTS) ok(p.ask.ar.length > 20 && p.ask.en.length > 20 && p.description.length > 10, `${p.name} has both languages`);
});

Deno.test("the tool list and the SQL function agree, tool for tool", () => {
  const sql = Deno.readTextFileSync(new URL("../supabase/migrations/20261211000000_assistant_links.sql", import.meta.url));
  const body = sql.slice(sql.indexOf("create or replace function public._mcp_run"), sql.indexOf("revoke execute on function public._mcp_run"));
  const handled = new Set<string>();
  for (const m of body.matchAll(/p_tool\s*(?:=\s*'([a-z_]+)'|in\s*\(([^)]*)\))/g)) {
    if (m[1]) handled.add(m[1]);
    else for (const n of m[2].matchAll(/'([a-z_]+)'/g)) handled.add(n[1]);
  }
  eq([...handled].sort(), TOOLS.map((t) => t.name).sort(), "every exposed tool is handled in SQL and every SQL tool is exposed");
  for (const status of ["new", "confirmed", "preparing", "delivered", "cancelled", "pending", "in_progress", "completed", "rejected", "issued", "partial", "paid", "void"]) ok(body.includes(`'${status}'`), `SQL knows the status ${status}`);
});

Deno.test("the questions and tool names shown on the dashboard page match the server's, word for word", () => {
  const src = Deno.readTextFileSync(new URL("../web/src/js/views/assistants.js", import.meta.url));
  const grab = (name: string) => {
    const a = src.indexOf(`const ${name} = `);
    ok(a >= 0, `${name} is defined in the page`);
    const open = src.indexOf(name === "AS_Q" ? "[" : "{", a), close = src.indexOf(name === "AS_Q" ? "\n];" : "\n};", open);
    ok(open > 0 && close > open, `${name} literal found`);
    return (0, eval)("(" + src.slice(open, close + 2).replace(/;$/, "") + ")");
  };
  const page = grab("AS_Q") as { id: string; ar: string; en: string; edit?: number }[];
  eq(page.map((q) => q.id), PROMPTS.map((p) => p.name), "same questions in the same order");
  for (const q of page) {
    const p = PROMPTS.find((x) => x.name === q.id)!;
    eq(q.ar, p.ask.ar, `${q.id}: Arabic text`);
    eq(q.en, p.ask.en, `${q.id}: English text`);
    eq(!!q.edit, !!p.edit, `${q.id}: needs-edit flag`);
  }
  const labels = grab("AS_TOOLS") as Record<string, [string, string]>;
  for (const t of TOOLS) ok(Array.isArray(labels[t.name]) && labels[t.name][0] && labels[t.name][1], `tool ${t.name} has an Arabic and an English label on the page`);
  for (const k of Object.keys(labels)) ok(TOOLS.some((t) => t.name === k), `label ${k} is for a real tool`);
});
