// Anonymous visitor analytics for published customer sites: page views and the shopping journey
// (saw the items, added, removed, opened the cart, sent the order). No raw IP is stored: the visitor is a daily hash.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cleanEvent } from "./logic.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const ok = (s = 204) => new Response(null, { status: s, headers: cors });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).slice(0, 8).map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return ok();
  if (req.method !== "POST") return ok(405);
  let b: any;
  try { b = await req.json(); } catch { return ok(400); }
  const site = String(b.site ?? "");
  if (!UUID.test(site)) return ok(400);
  if (b.dnt === true) return ok();
  const e = cleanEvent(b);
  if (!e) return ok(400);
  const path = String(b.path ?? "/").slice(0, 300);
  const ref = e.ev === "view" && b.ref ? String(b.ref).slice(0, 300) : null;

  const { data: w } = await db.from("websites").select("id,status").eq("id", site).maybeSingle();
  if (!w || w.status !== "published") return ok();

  const ua = req.headers.get("user-agent") ?? "";
  const device = /mobile|android|iphone/i.test(ua) ? "mobile" : /ipad|tablet/i.test(ua) ? "tablet" : "desktop";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const day = new Date().toISOString().slice(0, 10);
  const visitor = await sha(`${site}|${ip}|${ua}|${day}`); // daily anonymous hash, no raw IP stored

  // The visitor hash includes the User-Agent, which a flooder can vary; so also cap by network address and by site.
  if (ip) {
    const { data: allowed } = await db.rpc("sec_rate_hit", { p_key: `trk:${ip}`, p_window_s: 60, p_max: 120 });
    if (allowed === false) return ok(429);
  }
  const since = new Date(Date.now() - 60_000).toISOString();
  const [{ count }, { count: siteCount }] = await Promise.all([
    db.from("site_events").select("id", { count: "exact", head: true }).eq("website_id", site).eq("visitor", visitor).gte("created_at", since),
    db.from("site_events").select("id", { count: "exact", head: true }).eq("website_id", site).gte("created_at", since),
  ]);
  if ((count ?? 0) >= 60 || (siteCount ?? 0) >= 1500) return ok(429);

  await db.from("site_events").insert({ website_id: site, path, referrer: ref, device, country: req.headers.get("cf-ipcountry"), visitor, event: e.ev, item: e.item, value: e.value, session: e.sid });
  return ok();
});
