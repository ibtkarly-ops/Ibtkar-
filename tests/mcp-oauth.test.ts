// deno test -A --no-check tests/mcp-oauth.test.ts
import { makeHandler, subpath } from "../supabase/functions/mcp/handler.ts";
import { authorizationServer, protectedResource } from "../supabase/functions/mcp/oauth.ts";
import { MAX_BODY } from "../supabase/functions/mcp/logic.ts";

function eq(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}\n got  ${JSON.stringify(a)}\n want ${JSON.stringify(b)}`);
}
function ok(c: unknown, msg: string) { if (!c) throw new Error(msg); }

const BASE = "https://ibtkar.ly";
const KEY = "ab".repeat(32);
const FN = "https://ppegbmqkcdwopakewetl.supabase.co/functions/v1/mcp";
type Call = { fn: string; args: Record<string, unknown> };
// a fake database: one answer per function name (value or function), and a record of every call that reached it
function fake(answers: Record<string, unknown | ((a: Record<string, unknown>) => unknown)> = {}, fail: string[] = []) {
  const calls: Call[] = [];
  const rpc = (fn: string, args: Record<string, unknown>) => {
    calls.push({ fn, args });
    if (fail.includes(fn)) return Promise.resolve({ data: null, error: { message: "boom" } });
    const a = fn in answers ? answers[fn] : fn === "mcp_exec" ? { ok: true, kind: "claude", scope: "read" } : {};
    return Promise.resolve({ data: typeof a === "function" ? (a as (x: Record<string, unknown>) => unknown)(args) : a, error: null });
  };
  return { h: makeHandler({ rpc, base: BASE }), calls };
}
const go = (h: (r: Request) => Promise<Response>, method: string, path: string, o: { headers?: Record<string, string>; body?: string } = {}) =>
  h(new Request(FN + path, { method, headers: o.headers, body: o.body }));
const rpcBody = (method: string, params: unknown = {}, id: unknown = 1) => JSON.stringify({ jsonrpc: "2.0", id, method, params });
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
const FORM = { "content-type": "application/x-www-form-urlencoded" };
const tokenFields = { grant_type: "authorization_code", code: "c".repeat(64), redirect_uri: "https://claude.ai/api/mcp/auth_callback", client_id: "ibk_" + "1".repeat(32), code_verifier: "v".repeat(50) };

Deno.test("the route is whatever follows the function name", () => {
  eq(subpath("/functions/v1/mcp"), "", "bare function");
  eq(subpath("/functions/v1/mcp/"), "", "trailing slash");
  eq(subpath("/mcp"), "", "short form");
  eq(subpath("/functions/v1/mcp/oauth/token"), "/oauth/token", "token");
  eq(subpath("/mcp/oauth/register/"), "/oauth/register", "register, slash dropped");
  eq(subpath("/functions/v1/mcp/.well-known/oauth-protected-resource/mcp"), "/.well-known/oauth-protected-resource/mcp", "well-known keeps its tail");
  eq(subpath("/functions/v1/mcpx"), "/functions/v1/mcpx", "another function name is not ours");
});

Deno.test("no key: 401 that tells the assistant where to sign in", async () => {
  const f = fake();
  const r = await go(f.h, "POST", "", { body: rpcBody("initialize") });
  eq(r.status, 401, "401");
  eq(r.headers.get("www-authenticate"), `Bearer resource_metadata="${BASE}/.well-known/oauth-protected-resource"`, "challenge without an error code");
  eq(await r.json(), { error: "unauthorized" }, "body");
  eq(f.calls, [], "the database was not asked");
  ok((r.headers.get("access-control-expose-headers") ?? "").includes("www-authenticate"), "a browser client may read the challenge");
});

Deno.test("a key that is not a key: 401 invalid_token, the database is not asked", async () => {
  for (const [path, hdr] of [["?k=abc", {}], ["?k=" + "A".repeat(64), {}], ["", { authorization: "Bearer nope" }], ["", { authorization: "Bearer " + "g".repeat(64) }]] as const) {
    const f = fake();
    const r = await go(f.h, "POST", path, { headers: hdr, body: rpcBody("ping") });
    eq(r.status, 401, `401 for ${path}${JSON.stringify(hdr)}`);
    ok((r.headers.get("www-authenticate") ?? "").startsWith('Bearer error="invalid_token", resource_metadata='), "invalid_token challenge");
    eq(f.calls, [], "no database call");
  }
});

Deno.test("the access token is read from the Authorization header and goes to the database as the key", async () => {
  const f = fake();
  const r = await go(f.h, "POST", "", { headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" }, body: rpcBody("tools/list") });
  eq(r.status, 200, "200");
  eq((await r.json()).result.tools.length > 5, true, "the tool list came back");
  ok(f.calls.length >= 1 && f.calls.every((c) => c.fn === "mcp_exec" && c.args.p_token === KEY), "every call carries the bare key");
  const lower = await go(fake().h, "POST", "", { headers: { authorization: `bearer   ${KEY}  ` }, body: rpcBody("ping") });
  eq(lower.status, 200, "scheme is case-insensitive and spaces are tolerated");
});

Deno.test("the older private link (?k=) still works, and the header wins when both are sent", async () => {
  const f = fake();
  eq((await go(f.h, "POST", `?k=${KEY}`, { body: rpcBody("ping") })).status, 200, "?k= works");
  eq(f.calls[0].args.p_token, KEY, "key from the query");
  const other = "cd".repeat(32);
  const g = fake();
  await go(g.h, "POST", `?k=${KEY}`, { headers: { authorization: `Bearer ${other}` }, body: rpcBody("ping") });
  eq(g.calls[0].args.p_token, other, "header first");
});

Deno.test("the database says the key is dead: 401 with invalid_token", async () => {
  const f = fake({ mcp_exec: { error: "unauthorized" } });
  const r = await go(f.h, "POST", "", { headers: { authorization: `Bearer ${KEY}` }, body: rpcBody("tools/list") });
  eq(r.status, 401, "401");
  ok((r.headers.get("www-authenticate") ?? "").includes('error="invalid_token"'), "the assistant is told to sign in again");
  const g = fake({ mcp_exec: { error: "not_available", reason: "soon" } });
  const n = await go(g.h, "POST", "", { headers: { authorization: `Bearer ${KEY}` }, body: rpcBody("tools/list") });
  eq([n.status, (await n.json()).reason], [403, "soon"], "a closed service is 403, not a sign-in problem");
  eq(n.headers.get("www-authenticate"), null, "and carries no sign-in challenge");
});

Deno.test("the MCP door keeps its other manners", async () => {
  const f = fake();
  const opt = await go(f.h, "OPTIONS", "");
  eq([opt.status, opt.headers.get("access-control-allow-headers")?.includes("authorization")], [204, true], "preflight allows Authorization");
  eq((await go(f.h, "GET", "", { headers: { authorization: `Bearer ${KEY}` } })).status, 405, "GET is not allowed");
  eq((await go(f.h, "PUT", "")).status, 405, "PUT neither");
  eq((await go(f.h, "POST", "", { headers: { authorization: `Bearer ${KEY}`, "content-length": String(MAX_BODY + 1) }, body: "x" })).status, 413, "too large");
  const bad = await go(f.h, "POST", "", { headers: { authorization: `Bearer ${KEY}` }, body: "{nope" });
  eq(bad.status, 400, "broken JSON");
  eq((await go(f.h, "POST", "/nowhere", { headers: { authorization: `Bearer ${KEY}` }, body: "{}" })).status, 404, "unknown route");
  eq(f.calls, [], "none of that reached the database");
  const note = await go(f.h, "POST", "", { headers: { authorization: `Bearer ${KEY}` }, body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) });
  eq(note.status, 202, "a notification is 202");
});

Deno.test("discovery documents", async () => {
  const f = fake();
  for (const p of ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"]) {
    const r = await go(f.h, "GET", p);
    eq([r.status, await r.json()], [200, protectedResource(BASE)], `protected resource at ${p}`);
  }
  const a = await go(f.h, "GET", "/.well-known/oauth-authorization-server");
  const doc = await a.json();
  eq(doc, authorizationServer(BASE), "authorization server");
  eq([doc.issuer, doc.token_endpoint, doc.registration_endpoint, doc.authorization_endpoint], [BASE, `${BASE}/oauth/token`, `${BASE}/oauth/register`, `${BASE}/oauth/authorize`], "endpoints sit on the platform address");
  eq([doc.code_challenge_methods_supported, doc.token_endpoint_auth_methods_supported, doc.grant_types_supported, doc.response_types_supported], [["S256"], ["none"], ["authorization_code"], ["code"]], "PKCE S256, public clients, code flow");
  eq(protectedResource(BASE).resource, `${BASE}/mcp`, "the resource is the platform's /mcp");
  eq("scopes_supported" in doc, false, "no scopes are advertised: the owner chooses on the Allow page");
  eq((await go(f.h, "POST", "/.well-known/oauth-protected-resource")).status, 405, "POST refused");
  eq(f.calls, [], "no database for documents");
  const trailing = makeHandler({ rpc: () => Promise.reject(new Error("no")), base: "https://x.example///" });
  eq((await (await go(trailing, "GET", "/.well-known/oauth-authorization-server")).json()).issuer, "https://x.example", "a trailing slash on the base is dropped");
});

Deno.test("register: a good request", async () => {
  const f = fake({ oauth_client_register: { client_id: "ibk_" + "2".repeat(32), client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] } });
  const r = await go(f.h, "POST", "/oauth/register", { headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "Claude", redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], token_endpoint_auth_method: "client_secret_post", grant_types: ["authorization_code", "refresh_token"] }) });
  eq(r.status, 201, "201");
  const b = await r.json();
  eq([b.client_id, b.client_name, b.redirect_uris, b.token_endpoint_auth_method, b.grant_types, b.response_types], ["ibk_" + "2".repeat(32), "Claude", ["https://claude.ai/api/mcp/auth_callback"], "none", ["authorization_code"], ["code"]], "answer says public client, code grant");
  ok(typeof b.client_id_issued_at === "number" && !("client_secret" in b), "an issue time and no secret");
  eq(r.headers.get("cache-control"), "no-store", "not cached");
  eq(f.calls, [{ fn: "oauth_client_register", args: { p_name: "Claude", p_redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] } }], "one call, with the app's own words only");
});

Deno.test("register: bad requests never reach the database or are refused by it", async () => {
  const post = (b: string, f = fake()) => go(f.h, "POST", "/oauth/register", { body: b }).then(async (r) => ({ s: r.status, b: await r.json(), f }));
  for (const [name, body] of [["not json", "{nope"], ["no addresses", "{}"], ["empty list", '{"redirect_uris":[]}'], ["a string", '{"redirect_uris":"https://claude.ai/cb"}'],
    ["six", JSON.stringify({ redirect_uris: Array.from({ length: 6 }, (_, i) => `https://claude.ai/${i}`) })], ["a number inside", '{"redirect_uris":[5]}'], ["a very long one", JSON.stringify({ redirect_uris: ["https://claude.ai/" + "a".repeat(500)] })]] as const) {
    const x = await post(body);
    ok(x.s === 400 && ["invalid_redirect_uri", "invalid_client_metadata"].includes(x.b.error), `${name}: ${x.s} ${JSON.stringify(x.b)}`);
    eq(x.f.calls, [], `${name}: no database call`);
  }
  eq((await post("x".repeat(9000))).s, 413, "too large");
  const refused = await post('{"redirect_uris":["https://evil.com/cb"]}', fake({ oauth_client_register: { error: "invalid_redirect_uri" } }));
  eq([refused.s, refused.b.error], [400, "invalid_redirect_uri"], "the database refuses an address");
  const limited = await go(fake({ oauth_client_register: { error: "rate_limited" } }).h, "POST", "/oauth/register", { body: '{"redirect_uris":["https://claude.ai/cb"]}' });
  eq([limited.status, limited.headers.get("retry-after")], [429, "120"], "rate limited");
  eq((await post('{"redirect_uris":["https://claude.ai/cb"]}', fake({}, ["oauth_client_register"]))).s, 503, "database down");
  eq((await post('{"redirect_uris":["https://claude.ai/cb"]}', fake({ oauth_client_register: {} }))).s, 503, "an answer without a client id is not success");
  eq((await go(fake().h, "GET", "/oauth/register")).status, 405, "GET refused");
  const odd = fake({ oauth_client_register: { client_id: "ibk_" + "3".repeat(32), client_name: "Assistant", redirect_uris: ["https://claude.ai/cb"] } });
  await go(odd.h, "POST", "/oauth/register", { body: JSON.stringify({ client_name: { x: 1 }, redirect_uris: ["https://claude.ai/cb"] }) });
  eq(odd.calls[0].args.p_name, "", "a name that is not text is passed as empty (the database turns it into Assistant)");
});

Deno.test("token: code + verifier become the access token, and nothing else", async () => {
  const f = fake({ oauth_token_exchange: { access_token: "f".repeat(64), scope: "edit", kind: "claude" } });
  const r = await go(f.h, "POST", "/oauth/token", { headers: FORM, body: form(tokenFields) });
  eq(r.status, 200, "200");
  const b = await r.json();
  eq(b, { access_token: "f".repeat(64), token_type: "Bearer" }, "only the token and its type");
  eq([r.headers.get("cache-control"), r.headers.get("pragma")], ["no-store", "no-cache"], "never cached");
  eq(f.calls, [{ fn: "oauth_token_exchange", args: { p_code: tokenFields.code, p_client_id: tokenFields.client_id, p_redirect_uri: tokenFields.redirect_uri, p_verifier: tokenFields.code_verifier } }], "the call");
  const j = fake({ oauth_token_exchange: { access_token: "e".repeat(64) } });
  eq((await go(j.h, "POST", "/oauth/token", { headers: { "content-type": "application/json" }, body: JSON.stringify(tokenFields) })).status, 200, "a JSON body works too");
  const basic = fake({ oauth_token_exchange: { access_token: "d".repeat(64) } });
  const { client_id: _c, ...noId } = tokenFields;
  eq((await go(basic.h, "POST", "/oauth/token", { headers: { ...FORM, authorization: "Basic " + btoa(`${tokenFields.client_id}:`) }, body: form(noId) })).status, 200, "client id from Basic");
  eq(basic.calls[0].args.p_client_id, tokenFields.client_id, "and it is the one used");
  const withSecret = fake({ oauth_token_exchange: { access_token: "c".repeat(64) } });
  eq((await go(withSecret.h, "POST", "/oauth/token", { headers: FORM, body: form({ ...tokenFields, client_secret: "whatever", resource: "https://ibtkar.ly/mcp" }) })).status, 200, "a secret or a resource parameter is ignored");
});

Deno.test("token: every way to ask wrongly", async () => {
  const post = async (b: string, headers: Record<string, string>, f = fake({ oauth_token_exchange: { error: "invalid_grant" } })) => {
    const r = await go(f.h, "POST", "/oauth/token", { headers, body: b });
    return { s: r.status, b: await r.json(), c: r.headers.get("cache-control"), f };
  };
  for (const miss of ["code", "redirect_uri", "client_id", "code_verifier"]) {
    const { [miss]: _x, ...rest } = tokenFields as Record<string, string>;
    const x = await post(form(rest), FORM);
    eq([x.s, x.b.error], [400, "invalid_request"], `missing ${miss}`);
    eq(x.f.calls, [], `missing ${miss}: no database call`);
  }
  const rt = await post(form({ ...tokenFields, grant_type: "refresh_token", refresh_token: "r" }), FORM);
  eq([rt.s, rt.b.error], [400, "unsupported_grant_type"], "no refresh tokens are issued");
  eq((await post(form({ ...tokenFields, grant_type: "client_credentials" }), FORM)).b.error, "unsupported_grant_type", "client credentials");
  eq((await post("{nope", { "content-type": "application/json" })).b.error, "invalid_request", "broken JSON");
  eq((await post(form({ ...tokenFields, code: "c".repeat(300) }), FORM)).b.error, "invalid_request", "an absurdly long code");
  eq((await post("x".repeat(9000), FORM)).s, 413, "too large");
  const dead = await post(form(tokenFields), FORM);
  eq([dead.s, dead.b.error, dead.c], [400, "invalid_grant", "no-store"], "a bad, spent or expired code");
  const text = JSON.stringify(dead.b);
  ok(!text.includes(tokenFields.code) && !text.includes(tokenFields.code_verifier), "the answer never repeats the code or the verifier");
  eq((await post(form(tokenFields), FORM, fake({ oauth_token_exchange: { error: "invalid_grant", reason: "soon" } }))).b.error, "invalid_grant", "a closed service looks like any other refusal to the assistant");
  eq((await post(form(tokenFields), FORM, fake({}, ["oauth_token_exchange"]))).s, 503, "database down");
  eq((await go(fake().h, "GET", "/oauth/token")).status, 405, "GET refused");
});

// The edge worker (web/src/static/_worker.js) serves the same discovery documents at ibtkar.ly/.well-known/*: they must never drift apart.
Deno.test("the edge worker's discovery documents are the function's", async () => {
  const worker = (await import("../web/src/static/_worker.js")).default as { fetch: (r: Request, env: Record<string, unknown>, ctx: unknown) => Promise<Response> };
  const env = { SB_URL: "https://sb.test", ASSETS: { fetch: () => Promise.resolve(new Response("app")) } };
  const get = async (p: string) => await (await worker.fetch(new Request(BASE + p), env, { waitUntil() {} })).json();
  eq(await get("/.well-known/oauth-protected-resource"), protectedResource(BASE), "protected resource, worker vs function");
  eq(await get("/.well-known/oauth-authorization-server"), authorizationServer(BASE), "authorization server, worker vs function");
});
