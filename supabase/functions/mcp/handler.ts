// The HTTP half of the IBTIKAR MCP server, built from web-standard Request/Response only so the tests can call it directly with a fake database.
//   POST  /               the MCP endpoint (JSON-RPC). The key is the access token (Authorization: Bearer) or, for the older private links, ?k=
//   POST  /oauth/register dynamic client registration          POST /oauth/token  code -> access token
//   GET   /.well-known/oauth-protected-resource, /.well-known/oauth-authorization-server   (the dashboard host serves the same documents at its own address)
// Assistants reach this through https://ibtkar.ly/mcp (the platform's Worker forwards to this function); the direct Supabase address keeps working.
import { dispatch, MAX_BODY, parseBody, type Exec, type Reply } from "./logic.ts";
import { authorizationServer, challenge, DEFAULT_BASE, keyOf, protectedResource, register, token, type OReply, type Rpc } from "./oauth.ts";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-expose-headers": "www-authenticate, mcp-session-id",
};

// Whatever the platform put in front of the function name (/functions/v1/mcp, /mcp), the part after it is the route.
export function subpath(pathname: string): string {
  const i = pathname.search(/\/mcp(\/|$)/);
  const rest = i < 0 ? pathname : pathname.slice(i + 4);
  return rest.length > 1 ? rest.replace(/\/+$/, "") : "";
}

export function makeHandler(deps: { rpc: Rpc; base?: string }) {
  const base = (deps.base ?? DEFAULT_BASE).replace(/\/+$/, "");
  const send = (r: OReply, more: Record<string, string> = {}) => {
    const h = { ...cors, ...(r.headers ?? {}), ...more };
    return r.body === undefined ? new Response(null, { status: r.status, headers: h }) : new Response(JSON.stringify(r.body), { status: r.status, headers: { ...h, "content-type": "application/json" } });
  };
  const notAllowed = (allow: string) => new Response(null, { status: 405, headers: { ...cors, allow } });

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    const sub = subpath(url.pathname);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    if (/^\/\.well-known\/oauth-protected-resource(\/|$)/.test(sub)) {
      return req.method === "GET" ? send({ status: 200, body: protectedResource(base) }, { "cache-control": "public, max-age=300" }) : notAllowed("GET, OPTIONS");
    }
    if (/^\/\.well-known\/oauth-authorization-server(\/|$)/.test(sub)) {
      return req.method === "GET" ? send({ status: 200, body: authorizationServer(base) }, { "cache-control": "public, max-age=300" }) : notAllowed("GET, OPTIONS");
    }
    if (sub === "/oauth/register") return req.method === "POST" ? send(await register(await req.text(), deps.rpc)) : notAllowed("POST, OPTIONS");
    if (sub === "/oauth/token") {
      return req.method === "POST" ? send(await token(await req.text(), req.headers.get("content-type") ?? "", req.headers.get("authorization"), deps.rpc)) : notAllowed("POST, OPTIONS");
    }
    if (sub !== "") return send({ status: 404, body: { error: "not_found" } });

    // the MCP endpoint
    if (req.method !== "POST") return notAllowed("POST, OPTIONS");
    const { key, sent } = keyOf(req.headers.get("authorization"), url.searchParams.get("k"));
    const unauthorized = () => send({ status: 401, body: { error: "unauthorized" } }, { "www-authenticate": challenge(base, true) });
    if (!key) return sent ? unauthorized() : send({ status: 401, body: { error: "unauthorized" } }, { "www-authenticate": challenge(base, false) });
    if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return send({ status: 413, body: { error: "too_large" } });
    const p = parseBody(await req.text());
    if ("reply" in p) return send(p.reply);
    const exec: Exec = (tool, args) => deps.rpc("mcp_exec", { p_token: key, p_tool: tool, p_args: args });
    const r: Reply = await dispatch(p.msg, exec);
    return r.status === 401 ? unauthorized() : send(r);
  };
}
