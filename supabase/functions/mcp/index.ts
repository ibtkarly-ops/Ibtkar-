// IBTIKAR MCP server (Streamable HTTP, stateless). The owner's private link carries the key in ?k= ; every check, limit and data rule runs in
// the database function mcp_exec, so this file never sees a table. The protocol itself is in logic.ts.
import { createClient } from "npm:@supabase/supabase-js@2";
import { dispatch, MAX_BODY, parseBody, type Exec, type Reply } from "./logic.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id", "access-control-allow-methods": "POST, OPTIONS" };
const send = (r: Reply) => r.body === undefined
  ? new Response(null, { status: r.status, headers: cors })
  : new Response(JSON.stringify(r.body), { status: r.status, headers: { ...cors, "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { ...cors, allow: "POST, OPTIONS" } });
  const key = new URL(req.url).searchParams.get("k") ?? "";
  if (!/^[0-9a-f]{64}$/.test(key)) return send({ status: 401, body: { error: "unauthorized" } });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return send({ status: 413, body: { error: "too_large" } });
  const p = parseBody(await req.text());
  if ("reply" in p) return send(p.reply);
  const exec: Exec = (tool, args) => db.rpc("mcp_exec", { p_token: key, p_tool: tool, p_args: args });
  return send(await dispatch(p.msg, exec));
});
