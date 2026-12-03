// Pure checks for bookings and quote requests made from a customer's published service site.
// The visitor's browser only says WHICH service, WHICH options, WHICH day and start time. The service, its price, its
// duration and the working hours are all taken from the PUBLISHED page (its site-data JSON block), so a tampered request
// cannot change a price, book outside working hours or book a service that does not exist.

export type Opt = { n: string; p?: string };
export type Svc = { n: string; c?: string; p?: string; d?: string; m?: number; o?: Opt[] };
export type BookCfg = { days: number[]; from: number; to: number; step: number; cap: number; ahead: number; lead: number; off: string[]; tz: string; tbl: number | null };
export type Page = { items: Svc[]; cur: string; book: BookCfg | null; quote: boolean };

export const DEFAULT_TZ = "Africa/Tripoli";
/** The stored service name of a restaurant table reservation (the dashboard and the page show a translated label). */
export const TABLE_SVC = "__table";

/** "09:30" -> 570 (minutes from midnight); null when it is not a time of day. */
export function hm(v: unknown): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? "").trim());
  if (!m) return null;
  const h = +m[1], mi = +m[2];
  return h <= 24 && mi < 60 && (h < 24 || mi === 0) ? h * 60 + mi : null;
}
export const fmtHM = (min: number) => String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");

/** First number in a price ("50 د.ل", "٥٠", "1,250") or NaN. */
export function num(p: unknown): number {
  const s = String(p ?? "").replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/,/g, "");
  const m = s.match(/[0-9]+(?:\.[0-9]+)?/);
  return m ? parseFloat(m[0]) : NaN;
}
export const key = (n: unknown) => String(n ?? "").trim().toLowerCase();
export const cleanText = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
export const cleanSid = (v: unknown) => (typeof v === "string" && /^[a-z0-9]{8,32}$/.test(v) ? v : "");

function intIn(v: unknown, lo: number, hi: number, d: number) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
}
const validTz = (tz: unknown) => {
  try { new Intl.DateTimeFormat("en-US", { timeZone: String(tz) }); return String(tz); } catch { return DEFAULT_TZ; }
};

/** Services + booking rules + currency of the PUBLISHED page; null when the page carries none. */
export function pageServices(html: string): Page | null {
  const m = /<script[^>]*id=["']site-data["'][^>]*>([\s\S]*?)<\/script>/i.exec(String(html ?? ""));
  if (!m) return null;
  try {
    const d = JSON.parse(m[1]);
    const items: Svc[] = (Array.isArray(d.items) ? d.items : []).filter((i: any) => i && typeof i.n === "string" && i.n.trim()).slice(0, 200).map((i: any) => ({
      n: String(i.n).trim().slice(0, 80), c: typeof i.c === "string" ? i.c : "", p: typeof i.p === "string" || typeof i.p === "number" ? String(i.p) : "",
      m: i.m == null || i.m === "" ? undefined : intIn(i.m, 5, 1440, 60),
      o: (Array.isArray(i.o) ? i.o : []).filter((o: any) => o && typeof o.n === "string" && o.n.trim()).slice(0, 12).map((o: any) => ({ n: String(o.n).trim().slice(0, 60), p: o.p == null ? "" : String(o.p) })),
    }));
    let book: BookCfg | null = null;
    const b = d.book;
    if (b && typeof b === "object") {
      const from = hm(b.from), to = hm(b.to);
      const days: number[] = (Array.isArray(b.days) ? (b.days as unknown[]) : []).map((x) => Math.floor(Number(x))).filter((x) => x >= 0 && x <= 6);
      if (from !== null && to !== null && to > from && days.length) {
        book = {
          days: [...new Set(days)], from, to, step: intIn(b.step, 5, 240, 30), cap: intIn(b.cap, 1, 50, 1), ahead: intIn(b.ahead, 1, 180, 30), lead: intIn(b.lead, 0, 168, 1),
          off: (Array.isArray(b.off) ? b.off : []).filter((x: unknown) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, 400), tz: validTz(b.tz || DEFAULT_TZ),
          tbl: b.tbl == null || b.tbl === "" ? null : intIn(b.tbl, 15, 480, 90),
        };
      }
    }
    return { items, cur: typeof d.cur === "string" ? d.cur.slice(0, 8) : "", book, quote: d.quote === true };
  } catch { return null; }
}

/** Today's date (YYYY-MM-DD) and minutes since midnight in the business's own time zone. */
export function localNow(tz: string, at = new Date()): { date: string; min: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, min: (+g("hour")) * 60 + (+g("minute")) };
}

/** A real calendar date (rejects 2030-02-31) as a UTC day number, or null. */
export function dayNum(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(t);
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? Math.floor(t / 864e5) : null;
}

/** Can anything be booked on that day at all (open weekday, not a day off, inside today..today+ahead)? */
export function dayOpen(cfg: BookCfg, date: string, now: { date: string; min: number }): boolean {
  const n = dayNum(date), t = dayNum(now.date);
  if (n === null || t === null) return false;
  if (n < t || n > t + cfg.ahead) return false;
  if (cfg.off.includes(date)) return false;
  return cfg.days.includes(new Date(n * 864e5).getUTCDay());
}

export type Busy = { start: number; dur: number };
/** Every start time of that day for a service of `dur` minutes, with whether it can still be booked. */
export function slotsFor(cfg: BookCfg, dur: number, date: string, now: { date: string; min: number }, busy: Busy[]): { t: number; ok: boolean }[] {
  if (!dayOpen(cfg, date, now)) return [];
  const out: { t: number; ok: boolean }[] = [];
  const today = date === now.date;
  for (let s = cfg.from; s + dur <= cfg.to; s += cfg.step) {
    const early = today && s < now.min + cfg.lead * 60;
    const overlap = busy.filter((b) => b.start < s + dur && s < b.start + b.dur).length;
    out.push({ t: s, ok: !early && overlap < cfg.cap });
  }
  return out;
}

/** The booking priced from the page: service must exist, only its own options, duration from the page. */
export function priceBooking(page: Page, service: unknown, options: unknown): { svc: Svc; dur: number; price: number | null; opts: Opt[] } | null {
  if (!page.book) return null;
  if (page.book.tbl) return { svc: { n: TABLE_SVC }, dur: page.book.tbl, price: null, opts: [] };   // restaurant: a table, not a catalogue service
  const svc = page.items.find((i) => key(i.n) === key(service));
  if (!svc) return null;
  const dur = svc.m ?? page.book.step;
  const opts: Opt[] = [];
  for (const x of (Array.isArray(options) ? options : []).slice(0, 12)) {
    const o = (svc.o ?? []).find((q) => key(q.n) === key(x));
    if (!o) return null;
    if (!opts.some((q) => key(q.n) === key(o.n))) opts.push(o);
  }
  let price: number | null = null;
  const base = num(svc.p);
  if (!isNaN(base)) { price = base; for (const o of opts) { const v = num(o.p); if (!isNaN(v)) price += v; } price = Math.round(price * 100) / 100; }
  return { svc, dur, price, opts };
}

/** Name and phone must look real; returns the cleaned values or an error code. */
export function checkContact(name: unknown, phone: unknown): { name: string; phone: string } | "bad_name" | "bad_phone" {
  const n = cleanText(name, 80), p = cleanText(phone, 30);
  if (n.length < 2) return "bad_name";
  const digits = p.replace(/\D/g, "");
  if (!/^[+\d][\d\s()+-]*$/.test(p) || digits.length < 7 || digits.length > 15) return "bad_phone";
  return { name: n, phone: p };
}

/** The slot a visitor picked must be one the page's own rules would offer right now. */
export function slotAllowed(cfg: BookCfg, dur: number, date: string, start: number, now: { date: string; min: number }): boolean {
  if (!Number.isInteger(start) || start < cfg.from || (start - cfg.from) % cfg.step !== 0) return false;
  return slotsFor(cfg, dur, date, now, []).some((s) => s.t === start && s.ok);
}

// ---------------------------------------------------------------------------------------------------------------------------
// Resources: staff members (each does one booking at a time) and restaurant tables (best fit for the party).
// This is the same rule set as the database function pick_resource(); the database takes the lock and has the last word,
// this only decides which times are OFFERED. tests/bookings.test.ts keeps the two in step with explicit scenarios.
// ---------------------------------------------------------------------------------------------------------------------------
export type Res = { id: string; kind: "staff" | "table"; name: string; seats: number | null; services: string[]; days: number[]; from_min: number | null; to_min: number | null; max_per_day: number | null };
export type ResBusy = { resource_id: string | null; start: number; dur: number };

export function toRes(r: any): Res {
  return {
    id: String(r.id), kind: r.kind === "table" ? "table" : "staff", name: String(r.name ?? ""), seats: r.seats == null ? null : Number(r.seats),
    services: Array.isArray(r.services) ? r.services.map((x: unknown) => key(x)) : [],
    days: (Array.isArray(r.days) ? r.days : [0, 1, 2, 3, 4, 5, 6]).map((x: unknown) => Number(x)).filter((x: number) => x >= 0 && x <= 6),
    from_min: r.from_min == null ? null : Number(r.from_min), to_min: r.to_min == null ? null : Number(r.to_min), max_per_day: r.max_per_day == null ? null : Number(r.max_per_day),
  };
}

/** Can this resource take [start, start+dur) on that day, given what it already has? */
export function resFree(r: Res, kind: "staff" | "table", skey: string, party: number, date: string, start: number, dur: number, busy: ResBusy[]): boolean {
  const n = dayNum(date);
  if (n === null || r.kind !== kind) return false;
  if (kind === "staff" && r.services.length && !r.services.includes(skey)) return false;
  if (kind === "table" && (r.seats ?? 0) < Math.max(1, party)) return false;
  if (!r.days.includes(new Date(n * 864e5).getUTCDay())) return false;
  if (r.from_min !== null && start < r.from_min) return false;
  if (r.to_min !== null && start + dur > r.to_min) return false;
  const mine = busy.filter((b) => b.resource_id === r.id);
  if (mine.some((b) => b.start < start + dur && start < b.start + b.dur)) return false;
  if (r.max_per_day !== null && mine.length >= r.max_per_day) return false;
  return true;
}

/** The day's start times for a service of `dur` minutes; a time is offered when ANY eligible resource (or the wanted one) is free. */
export function slotsForResources(cfg: BookCfg, dur: number, date: string, now: { date: string; min: number }, rs: Res[], busy: ResBusy[], kind: "staff" | "table", skey: string, party: number, wanted: string | null): { t: number; ok: boolean }[] {
  if (!dayOpen(cfg, date, now)) return [];
  const pool = rs.filter((r) => r.kind === kind && (!wanted || r.id === wanted));
  const out: { t: number; ok: boolean }[] = [];
  const today = date === now.date;
  for (let s = cfg.from; s + dur <= cfg.to; s += cfg.step) {
    const early = today && s < now.min + cfg.lead * 60;
    out.push({ t: s, ok: !early && pool.some((r) => resFree(r, kind, skey, party, date, s, dur, busy)) });
  }
  return out;
}

/** Same check at booking time: the slot must be one the page's own rules and the resources would offer right now. */
export function slotAllowedRes(cfg: BookCfg, dur: number, date: string, start: number, now: { date: string; min: number }, rs: Res[], busy: ResBusy[], kind: "staff" | "table", skey: string, party: number, wanted: string | null): boolean {
  if (!Number.isInteger(start) || start < cfg.from || (start - cfg.from) % cfg.step !== 0) return false;
  return slotsForResources(cfg, dur, date, now, rs, busy, kind, skey, party, wanted).some((x) => x.t === start && x.ok);
}

// ---------------------------------------------------------------------------------------------------------------------------
// Invoices / payment link, uploads
// ---------------------------------------------------------------------------------------------------------------------------
/** The owner's payment link with {amount} {ref} {currency} filled in; only https links survive (the DB constraint says so too). */
export function payUrl(link: unknown, v: { amount: number; ref: string; currency?: string | null }): string | null {
  if (typeof link !== "string" || !/^https:\/\//i.test(link)) return null;
  const f = link.replace(/\{amount\}/g, encodeURIComponent(String(Math.round(v.amount * 100) / 100))).replace(/\{ref\}/g, encodeURIComponent(v.ref)).replace(/\{currency\}/g, encodeURIComponent(v.currency ?? ""));
  try { const u = new URL(f); return u.protocol === "https:" ? u.toString() : null; } catch { return null; }
}

export const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const MAX_FILE = 5 * 1024 * 1024;
/** Does the file START like what it claims to be? (The declared type is only a claim; the first bytes are not.) */
export function sniffFile(b: Uint8Array, mime: string): boolean {
  const at = (i: number, s: string) => s.split("").every((c, k) => b[i + k] === c.charCodeAt(0));
  if (mime === "image/png") return b.length > 8 && b[0] === 0x89 && at(1, "PNG") && b[4] === 0x0d && b[5] === 0x0a;
  if (mime === "image/jpeg") return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (mime === "image/webp") return b.length > 12 && at(0, "RIFF") && at(8, "WEBP");
  if (mime === "application/pdf") return b.length > 5 && at(0, "%PDF-");
  return false;
}
export const cleanFileName = (v: unknown) => String(v ?? "").replace(/[\u0000-\u001f\u007f\\/]/g, "_").trim().slice(0, 120) || "file";
