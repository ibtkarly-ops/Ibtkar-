// Public endpoint used by published service / restaurant sites (no login: verify_jwt is off, every input is checked here).
//   GET  ?site=<id>&date=YYYY-MM-DD&service=<name>[&staff=<id>&party=<n>] -> the day's start times and which are still free (never customer data)
//   POST {op, site, ...}
//     info                                   what this site offers: staff, tables, coupons, accounts, quote files
//     slots   {date, service, staff?, party?} same as the GET
//     book    {service, options[], date, start, name, phone, address?, note?, staff?, party?, coupon?, tok?}
//     quote   {service?, details, name, phone, address?, tok?}
//     coupon  {scope:"bookings"|"orders", code, phone?, service?, options[]?, items[]?}   -> the discount this code would give now
//     lookup  {kind:"booking"|"quote", no, phone}      status of a request (number + phone)
//     respond {no, phone, accept}                      the customer accepts/rejects an answered quote
//     invoice {no, phone}                              the customer's invoice (+ payments, + the owner's payment link)
//     attach / attach_done {no, phone, name, mime, size} | {path}   quote attachments: signed upload URL, then verification by content
//     signup / login / logout / overview / delete_account            the site's own customer accounts (phone + password)
// Prices, durations, hours and the booking rules come from the PUBLISHED page (logic.ts); staff / tables / coupons / accounts
// come from the database. The database functions take a per-site lock, so two visitors cannot get the same slot or coupon use.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  FILE_TYPES, MAX_FILE, TABLE_SVC, checkContact, cleanFileName, cleanSid, cleanText, dayNum, localNow, num, pageServices, payUrl, priceBooking, slotAllowed, slotAllowedRes, slotsFor, slotsForResources, sniffFile, toRes, key,
  type Page, type Res, type ResBusy,
} from "./logic.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "content-type": "application/json", "cache-control": "no-store" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIVE = ["pending", "confirmed", "in_progress"];

// best-effort per-address limiter (the database functions also limit what matters most: sign-ups, logins, coupon checks)
const hits = new Map<string, number[]>();
function limited(k: string, max: number, windowMs: number): boolean {
  const now = Date.now(), a = (hits.get(k) ?? []).filter((t) => now - t < windowMs);
  a.push(now); hits.set(k, a);
  if (hits.size > 5000) for (const [kk, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(kk);
  return a.length > max;
}

async function publishedPage(site: string): Promise<Page | null> {
  const { data: w } = await db.from("websites").select("id,status").eq("id", site).maybeSingle();
  if (!w || w.status !== "published") return null;
  const { data: pub } = await db.from("published_sites").select("html").eq("website_id", site).maybeSingle();
  return pageServices(pub?.html ?? "");
}

/** The resources and the day's bookings, and from them the times that can be offered. */
async function dayData(site: string, page: Page, date: string) {
  const cfg = page.book!, kind: "staff" | "table" = cfg.tbl ? "table" : "staff";
  const [{ data: rr }, { data: bk }] = await Promise.all([
    db.from("site_resources").select("id,kind,name,seats,services,days,from_min,to_min,max_per_day").eq("website_id", site).eq("kind", kind).eq("active", true).limit(100),
    db.from("site_bookings").select("start_min,dur_min,resource_id").eq("website_id", site).eq("slot_date", date).in("status", ACTIVE).limit(1000),
  ]);
  const rs: Res[] = (rr ?? []).map(toRes);
  const busy: ResBusy[] = (bk ?? []).map((r: any) => ({ resource_id: r.resource_id ?? null, start: r.start_min, dur: r.dur_min }));
  return { cfg, kind, rs, busy };
}

async function daySlots(site: string, page: Page, date: string, service: unknown, staff: string | null, party: number) {
  const p = priceBooking(page, service, []);
  if (!p) return { error: "bad_service" };
  const { cfg, kind, rs, busy } = await dayData(site, page, date);
  const now = localNow(cfg.tz);
  const slots = rs.length
    ? slotsForResources(cfg, p.dur, date, now, rs, busy, kind, key(p.svc.n), party, kind === "staff" ? staff : null)
    : slotsFor(cfg, p.dur, date, now, busy.map((x) => ({ start: x.start, dur: x.dur })));
  return { slots, dur: p.dur };
}

/** Customer account token -> customer id. null = guest; "bad" = a token was sent but is not valid (expired / wrong site). */
async function customerOf(site: string, tok: unknown): Promise<string | null | "bad"> {
  if (tok == null || tok === "") return null;
  if (typeof tok !== "string" || !/^[0-9a-f]{48}$/.test(tok)) return "bad";
  const { data } = await db.rpc("cust_from_token", { p_site: site, p_token: tok });
  return typeof data === "string" ? data : "bad";
}

const cleanPhone = (v: unknown) => cleanText(v, 30);
const ERR_STATUS: Record<string, number> = { rate_limited: 429, accounts_off: 404, files_off: 404, not_found: 404, locked: 423, bad_credentials: 401, phone_taken: 409, not_open: 409, too_many: 409 };
const COUPON = /coupon_[a-z_]+/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const url = new URL(req.url);
  const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "x";

  if (req.method === "GET") {
    const site = url.searchParams.get("site") ?? "", date = url.searchParams.get("date") ?? "";
    if (!UUID.test(site) || dayNum(date) === null) return out({ error: "bad_request" }, 400);
    const page = await publishedPage(site);
    if (!page?.book) return out({ error: "booking_off" }, 404);
    const staff = url.searchParams.get("staff"), party = Math.max(1, Math.min(50, Math.floor(Number(url.searchParams.get("party"))) || 1));
    const r = await daySlots(site, page, date, url.searchParams.get("service"), staff && UUID.test(staff) ? staff : null, party);
    return "error" in r ? out(r, 400) : out(r);
  }
  if (req.method !== "POST") return out({ error: "method_not_allowed" }, 405);

  let b: any;
  try { b = await req.json(); } catch { return out({ error: "bad_json" }, 400); }
  const site = String(b?.site ?? "");
  if (!UUID.test(site)) return out({ error: "bad_site" }, 400);
  const op = String(b?.op ?? "");

  // ---- the site's own customer accounts ----
  if (op === "signup" || op === "login" || op === "logout" || op === "overview" || op === "delete_account") {
    if (limited("acct:" + ip, 60, 10 * 60_000)) return out({ error: "rate_limited" }, 429);
    const pw = typeof b?.password === "string" ? b.password.slice(0, 200) : "";
    if (op === "signup") {
      const { data, error } = await db.rpc("cust_signup", { p_site: site, p_name: cleanText(b?.name, 80), p_phone: cleanPhone(b?.phone), p_password: pw, p_ip: ip });
      if (error) return out({ error: "save_failed" }, 500);
      return data?.ok ? out(data) : out({ error: data?.error ?? "save_failed" }, ERR_STATUS[data?.error] ?? 400);
    }
    if (op === "login") {
      const { data, error } = await db.rpc("cust_login", { p_site: site, p_phone: cleanPhone(b?.phone), p_password: pw, p_ip: ip });
      if (error) return out({ error: "save_failed" }, 500);
      return data?.ok ? out(data) : out({ error: data?.error ?? "bad_credentials" }, ERR_STATUS[data?.error] ?? 400);
    }
    const tok = typeof b?.tok === "string" ? b.tok : "";
    if (op === "logout") { await db.rpc("cust_logout", { p_site: site, p_token: tok }); return out({ ok: true }); }
    if (op === "overview") {
      const { data, error } = await db.rpc("cust_overview", { p_site: site, p_token: tok });
      if (error) return out({ error: "save_failed" }, 500);
      return data ? out({ ok: true, ...data }) : out({ error: "session_expired" }, 401);
    }
    const { data } = await db.rpc("cust_delete", { p_site: site, p_token: tok, p_password: pw });
    return data === true ? out({ ok: true }) : out({ error: "bad_credentials" }, 401);
  }

  // ---- number + phone lookups ----
  if (op === "lookup" || op === "respond" || op === "invoice") {
    if (limited("lk:" + ip, 30, 10 * 60_000)) return out({ error: "rate_limited" }, 429);
    const no = Math.floor(Number(b?.no));
    if (!Number.isInteger(no) || no < 1 || no > 1_000_000) return out({ error: "bad_request" }, 400);
    if (op === "invoice") {
      const { data, error } = await db.rpc("invoice_lookup", { p_site: site, p_no: no, p_phone: cleanPhone(b?.phone) });
      if (error) return out({ error: "lookup_failed" }, 500);
      if (!data) return out({ error: "not_found" }, 404);
      const { pay_link, ...inv } = data;
      const due = Math.max(0, Number(inv.total) - Number(inv.paid));
      return out({ ok: true, invoice: { ...inv, pay_url: pay_link && due > 0 ? payUrl(pay_link, { amount: due, ref: `${inv.prefix}-${String(inv.no).padStart(4, "0")}`, currency: inv.currency }) : null } });
    }
    if (op === "lookup") {
      const kind = b?.kind === "quote" ? "quote" : "booking";
      const { data, error } = await db.rpc("lookup_request", { p_site: site, p_kind: kind, p_no: no, p_phone: cleanPhone(b?.phone) });
      if (error) return out({ error: "lookup_failed" }, 500);
      return data ? out({ ok: true, request: data }) : out({ error: "not_found" }, 404);
    }
    const { data, error } = await db.rpc("respond_quote", { p_site: site, p_no: no, p_phone: cleanPhone(b?.phone), p_accept: b?.accept === true });
    if (error) return out({ error: "save_failed" }, 500);
    return data === "accepted" || data === "rejected" ? out({ ok: true, status: data }) : out({ error: data === "not_open" ? "not_open" : "not_found" }, data === "not_open" ? 409 : 404);
  }

  // ---- quote attachments: the browser uploads straight to private storage with a one-time signed URL; we verify the CONTENT afterwards ----
  if (op === "attach") {
    if (limited("att:" + ip, 20, 10 * 60_000)) return out({ error: "rate_limited" }, 429);
    const mime = String(b?.mime ?? ""), size = Math.floor(Number(b?.size));
    if (!(FILE_TYPES as readonly string[]).includes(mime)) return out({ error: "bad_type" }, 400);
    if (!Number.isInteger(size) || size < 1 || size > MAX_FILE) return out({ error: "too_big" }, 400);
    const no = Math.floor(Number(b?.no));
    const { data, error } = await db.rpc("quote_file_slot", { p_site: site, p_no: no, p_phone: cleanPhone(b?.phone), p_name: cleanFileName(b?.name), p_mime: mime, p_size: size });
    if (error) return out({ error: "save_failed" }, 500);
    if (!data?.ok) return out({ error: data?.error ?? "save_failed" }, ERR_STATUS[data?.error] ?? 400);
    const up = await db.storage.from("quote-files").createSignedUploadUrl(data.path);
    if (up.error || !up.data) { await db.rpc("quote_file_discard", { p_path: data.path }); return out({ error: "save_failed" }, 500); }
    return out({ ok: true, url: up.data.signedUrl, path: data.path });
  }
  if (op === "attach_done") {
    if (limited("attd:" + ip, 30, 10 * 60_000)) return out({ error: "rate_limited" }, 429);
    const path = String(b?.path ?? "");
    if (!path.startsWith(site + "/") || path.length > 200 || /\.\./.test(path)) return out({ error: "bad_request" }, 400);
    const { data: row } = await db.from("site_quote_files").select("mime,size,confirmed").eq("path", path).eq("website_id", site).maybeSingle();
    if (!row || row.confirmed) return out({ error: "not_found" }, 404);
    const dl = await db.storage.from("quote-files").download(path);
    if (dl.error || !dl.data) { await db.rpc("quote_file_discard", { p_path: path }); return out({ error: "upload_missing" }, 404); }
    const bytes = new Uint8Array(await dl.data.arrayBuffer());
    if (bytes.length < 1 || bytes.length > MAX_FILE || !sniffFile(bytes, row.mime)) {      // not what it claimed to be: gone
      await db.storage.from("quote-files").remove([path]); await db.rpc("quote_file_discard", { p_path: path });
      return out({ error: "bad_file" }, 400);
    }
    const { data: ok } = await db.rpc("quote_file_confirm", { p_path: path, p_size: bytes.length });
    return ok ? out({ ok: true }) : out({ error: "not_found" }, 404);
  }

  const page = await publishedPage(site);
  if (!page) return out({ error: "site_not_published" }, 404);

  if (op === "info") {
    if (limited("info:" + ip, 120, 10 * 60_000)) return out({ error: "rate_limited" }, 429);
    const [{ data: f }, { data: rr }, { count: cp }] = await Promise.all([
      db.from("site_features").select("accounts,quote_files").eq("website_id", site).maybeSingle(),
      db.from("site_resources").select("id,kind,name,seats,services").eq("website_id", site).eq("active", true).limit(100),
      db.from("site_coupons").select("id", { count: "exact", head: true }).eq("website_id", site).eq("active", true),
    ]);
    const table = !!page.book?.tbl;
    const staff = table ? [] : (rr ?? []).filter((r: any) => r.kind === "staff").map((r: any) => ({ id: r.id, name: r.name, services: (r.services ?? []) as string[] }));
    const seats = table ? (rr ?? []).filter((r: any) => r.kind === "table").map((r: any) => Number(r.seats) || 0) : [];
    return out({ ok: true, book: !!page.book, table, quote: page.quote, staff, max_party: seats.length ? Math.max(...seats) : table ? 12 : 0, accounts: !!f?.accounts, quote_files: !!f?.quote_files, coupons: (cp ?? 0) > 0 });
  }

  if (op === "slots") {
    if (limited("slots:" + ip, 240, 10 * 60_000)) return out({ error: "rate_limited" }, 429);
    const date = String(b?.date ?? "");
    if (!page.book) return out({ error: "booking_off" }, 404);
    if (dayNum(date) === null) return out({ error: "bad_request" }, 400);
    const staff = typeof b?.staff === "string" && UUID.test(b.staff) ? b.staff : null;
    const r = await daySlots(site, page, date, b?.service, staff, Math.max(1, Math.min(50, Math.floor(Number(b?.party)) || 1)));
    return "error" in r ? out(r, 400) : out(r);
  }

  if (op === "coupon") {
    const scope = b?.scope === "orders" ? "orders" : "bookings";
    let subtotal: number | null = null;
    if (scope === "bookings") {
      const p = priceBooking(page, b?.service, b?.options);
      subtotal = p?.price ?? null;
    } else {
      let t = 0, any = false; const seen = new Set<string>();
      for (const x of Array.isArray(b?.items) ? b.items.slice(0, 50) : []) {
        const it = page.items.find((i) => key(i.n) === key(x?.n));
        if (!it || seen.has(key(it.n))) continue;
        seen.add(key(it.n));
        const v = num(it.p), q = Math.max(1, Math.min(99, Math.floor(Number(x?.q) || 1)));
        if (!isNaN(v)) { t += v * q; any = true; }
      }
      subtotal = any ? Math.round(t * 100) / 100 : null;
    }
    const { data, error } = await db.rpc("coupon_preview", { p_site: site, p_code: cleanText(b?.code, 20), p_subtotal: subtotal, p_phone: cleanPhone(b?.phone) || null, p_scope: scope, p_ip: ip });
    if (error) return out({ error: "lookup_failed" }, 500);
    return data?.ok ? out({ ok: true, discount: Number(data.discount), subtotal, total: Math.round((Number(subtotal) - Number(data.discount)) * 100) / 100 }) : out({ error: data?.error ?? "coupon_invalid" }, data?.error === "rate_limited" ? 429 : 400);
  }

  // ---- creating a booking / quote ----
  if (op !== "book" && op !== "quote") return out({ error: "bad_op" }, 400);
  const sid = cleanSid(b.sid);
  const c = checkContact(b?.name, b?.phone);
  if (typeof c === "string") return out({ error: c }, 400);
  const cust = await customerOf(site, b?.tok);
  if (cust === "bad") return out({ error: "session_expired" }, 401);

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
    const kind: "staff" | "table" = cfg.tbl ? "table" : "staff";
    const party = kind === "table" ? Math.floor(Number(b?.party)) : 0;
    if (kind === "table" && !(party >= 1 && party <= 50)) return out({ error: "bad_party" }, 400);
    const staff = kind === "staff" && typeof b?.staff === "string" && UUID.test(b.staff) ? b.staff : null;
    const date = String(b?.date ?? ""), start = Math.floor(Number(b?.start));
    if (dayNum(date) === null) return out({ error: "slot_unavailable" }, 409);
    const { rs, busy } = await dayData(site, page, date);
    const now = localNow(cfg.tz);
    // with staff/tables the offered times come from their free time; without them the page's own rules apply and the database enforces the site-wide capacity
    const offered = rs.length ? slotAllowedRes(cfg, p.dur, date, start, now, rs, busy, kind, key(p.svc.n), party || 1, staff) : slotAllowed(cfg, p.dur, date, start, now);
    if (!offered) return out({ error: "slot_unavailable" }, 409);
    const { data, error } = await db.rpc("book_service2", {
      p_site: site, p_service: p.svc.n, p_options: p.opts.map((o) => o.n), p_date: date, p_start: start, p_dur: p.dur, p_cap: cfg.cap,
      p_price: p.price, p_currency: page.cur || null, p_name: c.name, p_phone: c.phone, p_address: cleanText(b?.address, 300) || null, p_note: cleanText(b?.note, 500) || null, p_session: sid || null,
      p_kind: kind, p_resource: staff, p_party: kind === "table" ? party : null, p_coupon: cleanText(b?.coupon, 20) || null, p_customer: cust,
    });
    if (error) {
      const m = error.message ?? "", cp = COUPON.exec(m)?.[0];
      if (cp) return out({ error: cp }, 400);
      if (/slot_taken/.test(m)) return out({ error: "slot_taken" }, 409);
      if (/bad_customer/.test(m)) return out({ error: "session_expired" }, 401);
      return out({ error: "save_failed" }, 500);
    }
    return out({ ok: true, booking_no: data?.booking_no, status: data?.status, resource: data?.resource ?? null, discount: data?.discount ?? 0, price: data?.price ?? null });
  }

  if (!page.quote) return out({ error: "quote_off" }, 404);
  const details = cleanText(b?.details, 1500);
  if (details.length < 5) return out({ error: "bad_details" }, 400);
  const svc = b?.service ? page.items.find((i) => key(i.n) === key(b.service)) : null;
  if (b?.service && !svc) return out({ error: "bad_service" }, 400);
  const { data, error } = await db.rpc("request_quote2", {
    p_site: site, p_service: svc?.n ?? null, p_details: details, p_name: c.name, p_phone: c.phone, p_address: cleanText(b?.address, 300) || null, p_session: sid || null, p_customer: cust,
  });
  if (error) return out({ error: /bad_customer/.test(error.message ?? "") ? "session_expired" : "save_failed" }, /bad_customer/.test(error.message ?? "") ? 401 : 500);
  return out({ ok: true, quote_no: data?.quote_no, status: data?.status });
});
