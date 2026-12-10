// IBTIKAR MCP server (Streamable HTTP, stateless). Every check, limit and data rule runs in the database (mcp_exec, oauth_*), so this file never sees a
// table. The protocol is in logic.ts, the OAuth sign-in in oauth.ts, the HTTP routing in handler.ts.
// Optional secret/setting: PUBLIC_BASE (default https://ibtkar.ly), the address assistants are told to sign in at.
import { createClient } from "npm:@supabase/supabase-js@2";
import { makeHandler } from "./handler.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
Deno.serve(makeHandler({ rpc: (fn, args) => db.rpc(fn, args), base: Deno.env.get("PUBLIC_BASE") || undefined }));
