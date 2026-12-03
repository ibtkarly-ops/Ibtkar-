// Public endpoint used by published customer sites (no login: verify_jwt is off, every input is checked here).
//   GET  ?site=<id>  -> live stock of the tracked items (so a sold-out item cannot be added)
//   POST {site, items:[{n,q}], name, note, ref, sid, coupon?, phone?, tok?} -> the order is re-priced from the PUBLISHED page and saved by
//        place_order2 (stock taken atomically; a short order is flagged, never lost). The owner is notified.
//        A coupon is checked again on the server; if it is refused (used up meanwhile) the order is STILL saved without the
//        discount and the owner's note says why, so a customer's order is never lost because of a code.
import { createClient } from "npm:@supabase/supabase-js@2";
import { cleanRef, cleanSid, cleanText, priceCart, publicStock, siteItems } from "./logic.ts";

const COUPON = /coupon_[a-z_]+/;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const out = (b: unknown, s = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json", ...extra } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const url = new URL(req.url);
  if (req.method === "GET") {
    const site = url.searchParams.get("site") ?? "";
    if (!UUID.test(site)) return out({ error: "bad_site" }, 400);
    const { data: w } = await db.from("websites").select("status").eq("id", site).maybeSingle();
    if (!w || w.status !== "published") return out({ stock: {} });
    const { data } = await db.from("site_stock").select("item_key,qty").eq("website_id", site).limit(500);
    return out({ stock: publicStock(data ?? []) }, 200, { "cache-control": "public, max-age=20" });
  }
  if (req.method !== "POST") return out({ error: "method_not_allowed" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return out({ error: "bad_json" }, 400); }
  const site = String(b?.site ?? "");
  if (!UUID.test(site)) return out({ error: "bad_site" }, 400);
  const { data: w } = await db.from("websites").select("id,status").eq("id", site).maybeSingle();
  if (!w || w.status !== "published") return out({ error: "site_not_published" }, 404);
  // flood guard: per tab session and per site
  const sid = cleanSid(b.sid);
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const [{ count: perSite }, { count: perSid }] = await Promise.all([
    db.from("site_orders").select("id", { count: "exact", head: true }).eq("website_id", site).gte("created_at", new Date(Date.now() - 60_000).toISOString()),
    sid ? db.from("site_orders").select("id", { count: "exact", head: true }).eq("website_id", site).eq("session", sid).gte("created_at", since) : Promise.resolve({ count: 0 }),
  ]);
  if ((perSite ?? 0) >= 30 || (perSid ?? 0) >= 5) return out({ error: "rate_limited" }, 429);
  const { data: pub } = await db.from("published_sites").select("html").eq("website_id", site).maybeSingle();
  const page = siteItems(pub?.html ?? "");
  if (!page) return out({ error: "no_items" }, 409);
  const priced = priceCart(b.items, page);
  if (!priced.lines.length) return out({ error: "no_items" }, 400);
  // a signed-in customer of this site (token from the bookings function's account ops); a bad/expired token just means "guest"
  let cust: string | null = null;
  if (typeof b.tok === "string" && /^[0-9a-f]{48}$/.test(b.tok)) {
    const { data: c } = await db.rpc("cust_from_token", { p_site: site, p_token: b.tok });
    if (typeof c === "string") cust = c;
  }
  const phone = cleanText(b.phone, 30) || null, coupon = cleanText(b.coupon, 20).toUpperCase() || null;
  const place = (cp: string | null, note: string | null) => db.rpc("place_order2", {
    p_site: site, p_lines: priced.lines, p_total: priced.total, p_currency: priced.currency,
    p_name: cleanText(b.name, 80) || null, p_phone: phone, p_note: note, p_ref: cleanRef(b.ref) || null, p_session: sid || null, p_coupon: cp, p_customer: cust,
  });
  const note0 = cleanText(b.note, 500) || null;
  let { data, error } = await place(coupon, note0);
  let couponError: string | null = null;
  if (error && coupon && COUPON.test(error.message ?? "")) {
    couponError = COUPON.exec(error.message)![0];
    ({ data, error } = await place(null, cleanText(`${note0 ?? ""} [${coupon}: ${couponError}]`, 500) || null));
  }
  if (error) return out({ error: "save_failed" }, 500);
  return out({ ok: true, order_no: data?.order_no, stock_short: !!data?.stock_short, discount: data?.discount ?? 0, total: data?.total ?? null, coupon_error: couponError });
});
