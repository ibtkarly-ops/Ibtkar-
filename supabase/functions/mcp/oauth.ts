// The sign-in half of the IBTIKAR MCP server (OAuth 2.1 authorization code + PKCE). No Deno APIs and no network in here: the tests drive it with a fake
// database. The rules (who may connect, which return addresses are allowed, PKCE, single-use codes) live in SQL: supabase/migrations/20261212000000_assistant_oauth.sql.
//
// The flow, as Claude / ChatGPT see it:
//   1. POST /mcp without a key            -> 401 + WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource"
//   2. GET  protected-resource metadata   -> { resource, authorization_servers: [issuer] }
//   3. GET  authorization-server metadata -> endpoints below
//   4. POST /oauth/register               -> a client id (this file -> oauth_client_register)
//   5. browser: /oauth/authorize          -> the Allow page in the dashboard (the owner signs in and presses Allow; oauth_approve gives a one-time code)
//   6. POST /oauth/token                  -> the access token (this file -> oauth_token_exchange). It is the key of an ordinary assistant link.
import type { Reply, RpcResult } from "./logic.ts";

export type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<RpcResult>;
export type OReply = Reply & { headers?: Record<string, string> };

export const DEFAULT_BASE = "https://ibtkar.ly";
const MAX_FORM = 8_000;
const NO_STORE = { "cache-control": "no-store", pragma: "no-cache" };
const plain = (o: unknown): Record<string, unknown> => (o && typeof o === "object" && !Array.isArray(o) ? (o as Record<string, unknown>) : {});
const str = (v: unknown, max: number): string => (typeof v === "string" && v.length <= max ? v : "");
const oerr = (status: number, error: string, description: string, headers: Record<string, string> = {}): OReply =>
  ({ status, body: { error, error_description: description }, headers: { ...NO_STORE, ...headers } });

// ---------------------------------------------------------------- discovery documents (RFC 9728 and RFC 8414)
export const protectedResource = (base: string) => ({
  resource: `${base}/mcp`,
  authorization_servers: [base],
  bearer_methods_supported: ["header"],
  resource_name: "IBTIKAR",
});
export const authorizationServer = (base: string) => ({
  issuer: base,
  authorization_endpoint: `${base}/oauth/authorize`,
  token_endpoint: `${base}/oauth/token`,
  registration_endpoint: `${base}/oauth/register`,
  response_types_supported: ["code"],
  response_modes_supported: ["query"],
  grant_types_supported: ["authorization_code"],
  token_endpoint_auth_methods_supported: ["none"],
  code_challenge_methods_supported: ["S256"],
});

// The header that tells an assistant where to start signing in. `invalid` = a key was sent but it is not (or no longer) valid.
export const challenge = (base: string, invalid: boolean) =>
  `Bearer ${invalid ? 'error="invalid_token", ' : ""}resource_metadata="${base}/.well-known/oauth-protected-resource"`;

// The key an assistant sends: the access token (Authorization: Bearer ...) or, for the older private links, ?k=...
export function keyOf(authorization: string | null, k: string | null): { key: string; sent: boolean } {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(authorization ?? "");
  const raw = m ? m[1] : (k ?? "");
  return { key: /^[0-9a-f]{64}$/.test(raw) ? raw : "", sent: raw !== "" };
}

// ---------------------------------------------------------------- POST /oauth/register  (RFC 7591)
export async function register(raw: string, rpc: Rpc): Promise<OReply> {
  if (raw.length > MAX_FORM) return oerr(413, "invalid_client_metadata", "too large");
  let b: Record<string, unknown>;
  try { b = plain(JSON.parse(raw)); } catch { return oerr(400, "invalid_client_metadata", "the body must be JSON"); }
  const uris = b.redirect_uris;
  if (!Array.isArray(uris) || uris.length < 1 || uris.length > 5 || uris.some((u) => typeof u !== "string" || u.length > 400)) {
    return oerr(400, "invalid_redirect_uri", "redirect_uris must list 1 to 5 addresses");
  }
  const r = await rpc("oauth_client_register", { p_name: str(b.client_name, 200), p_redirect_uris: uris });
  if (r.error) return oerr(503, "temporarily_unavailable", "try again in a moment");
  const d = plain(r.data);
  if (d.error === "invalid_redirect_uri") return oerr(400, "invalid_redirect_uri", "this return address is not allowed");
  if (d.error === "rate_limited") return oerr(429, "temporarily_unavailable", "too many registrations, try again in a few minutes", { "retry-after": "120" });
  if (typeof d.client_id !== "string") return oerr(503, "temporarily_unavailable", "try again in a moment");
  return {
    status: 201,
    headers: NO_STORE,
    body: {
      client_id: d.client_id,
      client_name: d.client_name,
      redirect_uris: d.redirect_uris,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
  };
}

// ---------------------------------------------------------------- POST /oauth/token  (RFC 6749 section 4.1.3 + PKCE, RFC 7636)
export async function token(raw: string, contentType: string, basic: string | null, rpc: Rpc): Promise<OReply> {
  if (raw.length > MAX_FORM) return oerr(413, "invalid_request", "too large");
  let p: Record<string, unknown> = {};
  try {
    if (/json/i.test(contentType)) p = plain(JSON.parse(raw));
    else for (const [k, v] of new URLSearchParams(raw)) p[k] = v;
  } catch { return oerr(400, "invalid_request", "could not read the body"); }
  if (p.grant_type !== "authorization_code") return oerr(400, "unsupported_grant_type", "only authorization_code is supported");
  let client = str(p.client_id, 100);
  if (!client && basic) {
    const m = /^Basic\s+(\S+)$/i.exec(basic);
    try { if (m) client = decodeURIComponent(atob(m[1]).split(":")[0] ?? ""); } catch { /* an unreadable header is the same as none */ }
  }
  const code = str(p.code, 200), uri = str(p.redirect_uri, 500), verifier = str(p.code_verifier, 200);
  if (!code || !uri || !verifier || !client) return oerr(400, "invalid_request", "code, redirect_uri, client_id and code_verifier are required");
  const r = await rpc("oauth_token_exchange", { p_code: code, p_client_id: client, p_redirect_uri: uri, p_verifier: verifier });
  if (r.error) return oerr(503, "server_error", "try again in a moment");
  const d = plain(r.data);
  if (typeof d.access_token !== "string") return oerr(400, "invalid_grant", "the code is invalid, expired or already used");
  return { status: 200, headers: NO_STORE, body: { access_token: d.access_token, token_type: "Bearer" } };
}
