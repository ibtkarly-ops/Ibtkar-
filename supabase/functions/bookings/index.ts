// Public endpoint used by published service sites (no login: verify_jwt is off, every input is checked here).
//   GET  ?site=<id>&date=YYYY-MM-DD&service=<name> -> the day's start times and which are still free (never customer data)
//   POST {op:"book",  site, service, options[], date, start, name, phone, address?, note?, sid}
//        {op:"quote", site, service?, details, name, phone, address?, sid}
//        {op:"lookup", site, kind:"booking"|"quote", no, phone}      -> status of a request (number + phone)
//        {op:"respond", site, no, phone, accept}                    -> the customer accepts/rejects an answered quote
// Prices, durations and working hours come from the PUBLISHED page (see logic.ts); the database function takes a per-site
// lock, so two visitors cannot get the same slot. The owner is notified.
import { createClient } from "npm:@supabase/supabase-js@2";
import { checkContact, cleanSid, cleanText, dayNum, localNow, pageServices, priceBooking, slotAllowed, slotsFor, key } from "./logic.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// best-effort per-address limiter for the lookup/respond calls (they need number + phone, this only slows guessing)
const hits = new Map<string, number[]>();
function limited(ip: string, max: number, windowMs: number): boolean {
  const now = Date.now(), a = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  a.push(now); hits.set(ip, a);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return a.length > max;
}

async function publishedPage(site: string) {
  const { data: w } = await db.from("websites").select("id,status").eq("id", site).maybeSingle();
  if (!w || w.status !== "published") return null;
  const { data: pub } = await db.from("published_sites").select("html").eq("website_id", site).maybeSingle();
  return pageServices(pub?.html ?? "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const url = new URL(req.url);
  const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "x";

  if (req.method === "GET") {
    const site = url.searchParams.get("site") ?? "", date = url.searchParams.get("date") ?? "";
    if (!UUID.test(site) || dayNum(date) === null) return out({ error: "bad_request" }, 400);
    const page = await publishedPage(site);
    if (!page?.book) return out({ error: "booking_off" }, 404);
    const p = priceBooking(page, url.searchParams.get("service"), []);
    if (!p) return out({ error: "bad_service" }, 400);
    const now = localNow(page.book.tz);
    const { data } = await db.from("site_bookings").select("start_min,dur_min").eq("website_id", site).eq("slot_date", date).in("status", ["pending", "confirmed", "in_progress"]).limit(500);
    const busy = (data ?? []).map((r: any) => ({ start: r.start_min, dur: r.dur_min }));
    return out({ slots: slotsFor(page.book, p.dur, date, now, busy), dur: p.dur });
  }
  if (req.method !== "POST") return out({ error: "method_not_allowed" }, 405);

  let b: any;
  try { b = await req.json(); } catch { return out({ error: "bad_json" }, 400); }
  const site = String(b?.site ?? "");
  if (!UUID.test(site)) return out({ error: "bad_site" }, 400);
  const op = String(b?.op ?? "");

  if (op === "lookup" || op === "respond") {
    if (limited(ip, 30, 10 * 60_000)) return out({ error: "rate_limited" }, 429);
    const no = Math.floor(Number(b?.no));
    if (!Number.isInteger(no) || no < 1 || no > 1_000_000) return out({ error: "bad_request" }, 400);
    if (op === "lookup") {
      const kind = b?.kind === "quote" ? "quote" : "booking";
      const { data, error } = await db.rpc("lookup_request", { p_site: site, p_kind: kind, p_no: no, p_phone: cleanText(b?.phone, 30) });
      if (error) return out({ error: "lookup_failed" }, 500);
      return data ? out({ ok: true, request: data }) : out({ error: "not_found" }, 404);
    }
    const { data, error } = await db.rpc("respond_quote", { p_site: site, p_no: no, p_phone: cleanText(b?.phone, 30), p_accept: b?.accept === true });
    if (error) return out({ error: "save_failed" }, 500);
    return data === "accepted" || data === "rejected" ? out({ ok: true, status: data }) : out({ error: data === "not_open" ? "not_open" : "not_found" }, data === "not_open" ? 409 : 404);
  }

  const page = await publishedPage(site);
  if (!page) return out({ error: "site_not_published" }, 404);
  const sid = cleanSid(b.sid);
  const c = checkContact(b?.name, b?.phone);
  if (typeof c === "string") return out({ error: c }, 400);

  // flood guard: per site and per tab session, counted on what was actually saved
  const table = op === "book" ? "site_bookings" : "site_quotes";
  const [{ count: perSite }, { count: perSid }] = await Promise.all([
    db.from(table).select("id", { count: "exact", head: true }).eq("website_id", site).gte("created_at", new Date(Date.now() - 60_000).toISOString()),
    sid ? db.from(table).select("id", { count: "exact", head: true }).eq("website_id", site).eq("session", sid).gte("created_at", new Date(Date.now() - 10 * 60_000).toISOString()) : Promise.resolve({ count: 0 }),
  ]);
  if ((perSite ?? 0) >= 30 || (perSid ?? 0) >= 5) return out({ error: "rate_limited" }, 429);

  if (op === "book") {
    const cfg = page.book;
    if (!cfg) return out({ error: "booking_off" }, 404);
    const p = priceBooking(page, b?.service, b?.options);
    if (!p) return out({ error: "bad_service" }, 400);
    const date = String(b?.date ?? ""), start = Math.floor(Number(b?.start));
    if (dayNum(date) === null || !slotAllowed(cfg, p.dur, date, start, localNow(cfg.tz))) return out({ error: "slot_unavailable" }, 409);
    const { data, error } = await db.rpc("book_service", {
      p_site: site, p_service: p.svc.n, p_options: p.opts.map((o) => o.n), p_date: date, p_start: start, p_dur: p.dur, p_cap: cfg.cap,
      p_price: p.price, p_currency: page.cur || null, p_name: c.name, p_phone: c.phone, p_address: cleanText(b?.address, 300) || null, p_note: cleanText(b?.note, 500) || null, p_session: sid || null,
    });
    if (error) return out({ error: /slot_taken/.test(error.message) ? "slot_taken" : "save_failed" }, /slot_taken/.test(error.message) ? 409 : 500);
    return out({ ok: true, booking_no: data?.booking_no, status: data?.status });
  }

  if (op === "quote") {
    if (!page.quote) return out({ error: "quote_off" }, 404);
    const details = cleanText(b?.details, 1500);
    if (details.length < 5) return out({ error: "bad_details" }, 400);
    const svc = b?.service ? page.items.find((i) => key(i.n) === key(b.service)) : null;
    if (b?.service && !svc) return out({ error: "bad_service" }, 400);
    const { data, error } = await db.rpc("request_quote", {
      p_site: site, p_service: svc?.n ?? null, p_details: details, p_name: c.name, p_phone: c.phone, p_address: cleanText(b?.address, 300) || null, p_session: sid || null,
    });
    if (error) return out({ error: "save_failed" }, 500);
    return out({ ok: true, quote_no: data?.quote_no, status: data?.status });
  }
  return out({ error: "bad_op" }, 400);
});
