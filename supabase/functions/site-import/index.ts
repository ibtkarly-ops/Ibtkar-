// POST { website_id, url }  (Authorization: Bearer <user JWT>)
// Pulls a public site (SSRF-guarded), then publishes it as a NEW immutable release through the
// owner's own session: owns_website + site_publish_block + size/MIME rules all apply in publish_release().
import { createClient } from "npm:@supabase/supabase-js@2";
import { importSite } from "./core.js";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info", "access-control-allow-methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "content-type": "application/json" } });

async function resolve(host: string): Promise<string[]> {
  const out: string[] = [];
  for (const t of ["A", "AAAA"] as const) { try { out.push(...(await Deno.resolveDns(host, t))); } catch { /* none */ } }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "auth" }, 401);
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ error: "auth" }, 401);
  let body: { website_id?: string; url?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  if (!body.website_id || !/^[0-9a-f-]{36}$/i.test(body.website_id) || !body.url || body.url.length > 500) return json({ error: "bad_input" }, 400);

  // ownership check first (RLS: only the owner/admin sees the row) so strangers cannot use us as a crawler
  const { data: w } = await sb.from("websites").select("id").eq("id", body.website_id).maybeSingle();
  if (!w) return json({ error: "forbidden" }, 403);

  let r;
  try { r = await importSite(body.url, { fetch, resolve }); }
  catch (e) { const m = String((e as Error).message || e); return json({ error: m.startsWith("blocked:") ? "blocked" : "import_failed", detail: m.slice(0, 120) }, 422); }

  const host = new URL(body.url).hostname.slice(0, 80);
  const { data, error } = await sb.rpc("publish_release", { p_website: body.website_id, p_files: r.files, p_note: "import: " + host });
  if (error) return json({ error: "publish_failed", detail: error.message.slice(0, 160) }, 422);
  return json({ ok: true, release: data, pages: r.pages, assets: r.assets, skipped: r.skipped, skippedCount: r.skippedCount, warnings: r.warnings, ms: r.ms });
});
