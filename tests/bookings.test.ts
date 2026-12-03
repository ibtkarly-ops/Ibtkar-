// deno test --no-check tests/bookings.test.ts
import { TABLE_SVC, checkContact, cleanFileName, dayNum, dayOpen, fmtHM, hm, localNow, pageServices, payUrl, priceBooking, slotAllowed, slotAllowedRes, slotsFor, slotsForResources, sniffFile, toRes, type ResBusy } from "../supabase/functions/bookings/logic.ts";

function eq(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}\n got  ${JSON.stringify(a)}\n want ${JSON.stringify(b)}`);
}
const ok = (c: unknown, msg: string) => { if (!c) throw new Error(msg); };

const page = (d: unknown) => `<html><body><script type="application/json" id="site-data">${JSON.stringify(d)}</script></body></html>`;
const SD = {
  cur: "د.ل",
  items: [
    { n: "Deep clean", c: "Home", p: "120", m: 120, o: [{ n: "Windows", p: "30" }, { n: "Carpets", p: "٤٠" }] },
    { n: "Quick visit", p: "اتصل للسعر", m: 30 },
    { n: "No duration", p: "50" },
  ],
  // Sunday..Thursday, 09:00-17:00, every 30 minutes, one customer at a time, 2 hours notice, 30 days ahead
  book: { days: [0, 1, 2, 3, 4], from: "09:00", to: "17:00", step: 30, cap: 1, ahead: 30, lead: 2, off: ["2030-01-10"], tz: "Africa/Tripoli" },
  quote: true,
};
const P = pageServices(page(SD))!;
const CFG = P.book!;
const NOW = { date: "2030-01-07", min: 8 * 60 };   // Monday 08:00 in the business's time zone

Deno.test("hm parses times of day and rejects the rest", () => {
  eq(hm("09:30"), 570, "09:30"); eq(hm("24:00"), 1440, "24:00");
  for (const bad of ["25:00", "9", "09:60", "24:30", "", null, "ab:cd"]) eq(hm(bad), null, String(bad));
  eq(fmtHM(570), "09:30", "fmt");
});

Deno.test("the page is the source: services, options, durations, rules; missing or broken rules turn bookings off", () => {
  eq(P.items.length, 3, "items"); eq(P.items[0].m, 120, "duration"); eq(P.items[0].o?.length, 2, "options"); eq(P.items[2].m, undefined, "no duration given");
  eq([CFG.from, CFG.to, CFG.cap, P.quote], [540, 1020, 1, true], "rules");
  eq(pageServices(page({ items: [{ n: "a" }] }))?.book, null, "no rules");
  eq(pageServices(page({ items: [{ n: "a" }], book: { days: [1], from: "17:00", to: "09:00" } }))?.book, null, "reversed hours");
  eq(pageServices(page({ items: [{ n: "a" }], book: { days: [9], from: "09:00", to: "17:00" } }))?.book, null, "no valid weekday");
  eq(pageServices("<html></html>"), null, "no site-data");
  eq(pageServices(page({ items: [{ n: "a" }], book: { days: [1], from: "09:00", to: "17:00", tz: "Not/AZone" } }))?.book?.tz, "Africa/Tripoli", "bad tz falls back");
  eq(pageServices(page({ items: [{ n: "a" }], book: { days: [1], from: "09:00", to: "17:00", cap: 9999, step: 1 } }))?.book?.cap, 50, "cap is bounded");
});

Deno.test("calendar: real dates only; weekdays, days off and the booking window", () => {
  eq(dayNum("2030-02-31"), null, "feb 31"); eq(dayNum("2030-13-01"), null, "month 13"); eq(dayNum("junk"), null, "junk");
  ok(dayOpen(CFG, "2030-01-07", NOW), "Monday today is open");
  ok(dayOpen(CFG, "2030-01-13", NOW), "Sunday is a working day here");
  ok(!dayOpen(CFG, "2030-01-11", NOW), "Friday is closed");
  ok(!dayOpen(CFG, "2030-01-12", NOW), "Saturday is closed");
  ok(!dayOpen(CFG, "2030-01-10", NOW), "a listed day off is closed");
  ok(!dayOpen(CFG, "2030-01-06", NOW), "yesterday is closed");
  ok(dayOpen(CFG, "2030-02-06", NOW), "the last day of the window (30 days ahead, a Wednesday) is open");
  ok(!dayOpen(CFG, "2030-02-07", NOW), "31 days ahead is beyond the booking window");
});

Deno.test("local time in the business time zone, including across midnight", () => {
  eq(localNow("Africa/Tripoli", new Date("2030-01-07T06:30:00Z")), { date: "2030-01-07", min: 510 }, "08:30 Tripoli");
  eq(localNow("Africa/Tripoli", new Date("2030-01-07T22:30:00Z")), { date: "2030-01-08", min: 30 }, "00:30 next day");
});

Deno.test("slots: working hours, service length, notice time, overlaps, capacity", () => {
  // a 2 hour service starting every 30 minutes until 15:00; the first 2 hours from 08:00 are not bookable
  const s = slotsFor(CFG, 120, "2030-01-07", NOW, []);
  eq([s[0], s[s.length - 1]], [{ t: 540, ok: false }, { t: 900, ok: true }], "range and notice");
  eq(s.find((x) => x.t === 600)?.ok, true, "10:00 is the first bookable start");
  // a 60 minute booking at 10:00 blocks every start that would overlap it, not just the same start
  const busy = [{ start: 600, dur: 60 }];
  const t = slotsFor(CFG, 120, "2030-01-07", NOW, busy);
  eq([570, 600, 630, 660].map((x) => t.find((y) => y.t === x)?.ok), [false, false, false, true], "overlap edges (11:00 starts right after)");
  // two customers at a time: the same busy slot is still free once, then full
  eq(slotsFor({ ...CFG, cap: 2 }, 120, "2030-01-07", NOW, busy).find((x) => x.t === 600)?.ok, true, "capacity 2, one booked");
  eq(slotsFor({ ...CFG, cap: 2 }, 120, "2030-01-07", NOW, [...busy, { start: 600, dur: 60 }]).find((x) => x.t === 600)?.ok, false, "capacity 2, two booked");
  eq(slotsFor(CFG, 120, "2030-01-11", NOW, []), [], "closed day has no slots");
  eq(slotsFor(CFG, 30, "2030-01-08", NOW, []).length, 16, "a 30 minute service: 16 starts from 09:00 to 16:30");
  eq(slotsFor(CFG, 600, "2030-01-08", NOW, []), [], "a service longer than the working day cannot be booked");
});

Deno.test("what the visitor picked is checked again against those rules", () => {
  ok(slotAllowed(CFG, 60, "2030-01-08", 600, NOW), "aligned slot on an open day");
  ok(!slotAllowed(CFG, 60, "2030-01-08", 615, NOW), "not on the step grid");
  ok(!slotAllowed(CFG, 60, "2030-01-08", 480, NOW), "before opening");
  ok(!slotAllowed(CFG, 60, "2030-01-08", 990 + 30, NOW), "runs past closing");
  ok(!slotAllowed(CFG, 60, "2030-01-07", 540, NOW), "inside the notice period");
  ok(!slotAllowed(CFG, 60, "2030-01-11", 600, NOW), "closed day");
  ok(!slotAllowed(CFG, 60, "2030-01-08", 600.5, NOW), "not a whole number");
  ok(!slotAllowed(CFG, 60, "2030-01-08", NaN, NOW), "NaN");
});

Deno.test("the booking is priced from the page: a tampered request changes nothing", () => {
  const a = priceBooking(P, "deep CLEAN", ["Windows", "carpets", "windows"])!;
  eq([a.svc.n, a.dur, a.price, a.opts.map((o) => o.n)], ["Deep clean", 120, 190, ["Windows", "Carpets"]], "service, duration, price, options (case-insensitive, deduplicated, Arabic digits)");
  eq(priceBooking(P, "Deep clean", ["Free gold"]), null, "an option the service does not have");
  eq(priceBooking(P, "Hacked service", []), null, "unknown service");
  eq(priceBooking(P, "Quick visit", [])?.price, null, "no numeric price on the page -> no price");
  eq(priceBooking(P, "No duration", [])?.dur, 30, "no duration on the page -> one slot");
  eq(priceBooking({ ...P, book: null }, "Deep clean", []), null, "bookings off");
});

Deno.test("name and phone must look real", () => {
  eq(checkContact("  Ali  ", "+218 91 234 5678"), { name: "Ali", phone: "+218 91 234 5678" }, "good");
  eq(checkContact("A", "0912345678"), "bad_name", "short name");
  eq(checkContact("Ali", "123"), "bad_phone", "short phone");
  eq(checkContact("Ali", "call me maybe"), "bad_phone", "letters");
  eq(checkContact("Ali", "1".repeat(20)), "bad_phone", "too long");
});

// ---------------------------------------------------------------------------------------------------------------------------
// Staff / tables / pay link / uploads (the database function pick_resource() applies the same rules; tests/sql/service_suite.sql
// checks it against the live database)
// ---------------------------------------------------------------------------------------------------------------------------
const MON = "2030-01-07", TUE = "2030-01-08";   // 2030-01-07 is a Monday
const NOW0 = { date: "2030-01-01", min: 0 };
const OPEN = { ...CFG, days: [0, 1, 2, 3, 4, 5, 6], off: [], lead: 0, ahead: 400 };
const TOPEN = { ...OPEN, from: 600, to: 1380 };   // a restaurant open 10:00-23:00
const R = (o: Record<string, unknown>) => toRes({ kind: "staff", days: [0, 1, 2, 3, 4, 5, 6], services: [], ...o });
const okAt = (xs: { t: number; ok: boolean }[], t: number) => xs.find((x) => x.t === t)?.ok;

Deno.test("staff: a time is offered while ANY staff member is free; two bookings need two staff", () => {
  const rs = [R({ id: "a", name: "Ali" }), R({ id: "b", name: "Omar" })];
  const one: ResBusy[] = [{ resource_id: "a", start: 600, dur: 60 }];
  const two: ResBusy[] = [...one, { resource_id: "b", start: 600, dur: 60 }];
  ok(okAt(slotsForResources(OPEN, 60, MON, NOW0, rs, [], "staff", "cut", 1, null), 600) === true, "free with nobody booked");
  ok(okAt(slotsForResources(OPEN, 60, MON, NOW0, rs, one, "staff", "cut", 1, null), 600) === true, "still free: Omar has no booking");
  ok(okAt(slotsForResources(OPEN, 60, MON, NOW0, rs, two, "staff", "cut", 1, null), 600) === false, "both busy => not offered");
  ok(okAt(slotsForResources(OPEN, 60, MON, NOW0, rs, two, "staff", "cut", 1, null), 630) === false, "an overlapping start is not offered either");
  ok(okAt(slotsForResources(OPEN, 60, MON, NOW0, rs, two, "staff", "cut", 1, null), 660) === true, "after they finish it is free");
});

Deno.test("staff: a chosen staff member only; services, days, hours and the daily cap are respected", () => {
  const rs = [R({ id: "a", name: "Ali", services: ["color"] }), R({ id: "b", name: "Omar", days: [2], from_min: 600, to_min: 840, max_per_day: 1 })];
  ok(okAt(slotsForResources(OPEN, 30, MON, NOW0, rs, [], "staff", "cut", 1, null), 600) === false, "Ali does not do cuts; Omar works Tuesdays only => nothing on Monday");
  ok(okAt(slotsForResources(OPEN, 30, MON, NOW0, rs, [], "staff", "color", 1, null), 600) === true, "Ali does colour");
  ok(okAt(slotsForResources(OPEN, 30, MON, NOW0, rs, [], "staff", "color", 1, "b"), 600) === false, "asking for Omar on his day off");
  ok(okAt(slotsForResources(OPEN, 30, TUE, NOW0, rs, [], "staff", "cut", 1, "b"), 570) === false, "before Omar's own hours");
  ok(okAt(slotsForResources(OPEN, 30, TUE, NOW0, rs, [], "staff", "cut", 1, "b"), 600) === true, "inside Omar's hours");
  ok(okAt(slotsForResources(OPEN, 30, TUE, NOW0, rs, [], "staff", "cut", 1, "b"), 840) === false, "a booking may not run past Omar's closing time");
  ok(okAt(slotsForResources(OPEN, 30, TUE, NOW0, rs, [{ resource_id: "b", start: 600, dur: 30 }], "staff", "cut", 1, "b"), 660) === false, "daily cap 1 reached");
});

Deno.test("tables: the party must fit, one table per party at a time", () => {
  const rs = [R({ id: "t1", kind: "table", name: "T2", seats: 2 }), R({ id: "t2", kind: "table", name: "T4", seats: 4 })];
  const busy1: ResBusy[] = [{ resource_id: "t1", start: 1200, dur: 90 }];
  const busy2: ResBusy[] = [...busy1, { resource_id: "t2", start: 1200, dur: 90 }];
  ok(okAt(slotsForResources(TOPEN, 90, MON, NOW0, rs, [], "table", "__table", 2, null), 1200) === true, "party of 2");
  ok(okAt(slotsForResources(TOPEN, 90, MON, NOW0, rs, busy1, "table", "__table", 2, null), 1200) === true, "the big table is still free for 2");
  ok(okAt(slotsForResources(TOPEN, 90, MON, NOW0, rs, busy1, "table", "__table", 3, null), 1200) === true, "party of 3 fits the 4-seater");
  ok(okAt(slotsForResources(TOPEN, 90, MON, NOW0, rs, busy2, "table", "__table", 2, null), 1200) === false, "no table left");
  ok(okAt(slotsForResources(TOPEN, 90, MON, NOW0, rs, [], "table", "__table", 5, null), 1200) === false, "no table seats 5");
  ok(slotAllowedRes(TOPEN, 90, MON, 1200, NOW0, rs, busy1, "table", "__table", 2, null) === true, "slotAllowedRes agrees");
  ok(slotAllowedRes(TOPEN, 90, MON, 1201, NOW0, rs, [], "table", "__table", 2, null) === false, "off-grid start refused");
});

Deno.test("restaurant page: book.tbl turns the booking into a table reservation (no catalogue service, no price)", () => {
  const rp = pageServices(page({ items: [{ n: "Burger", p: "20" }], cur: "د.ل", book: { ...SD.book, tbl: 90 } }))!;
  eq(rp.book!.tbl, 90, "tbl parsed");
  const p = priceBooking(rp, "anything", ["junk"])!;
  eq([p.svc.n, p.dur, p.price, p.opts.length], [TABLE_SVC, 90, null, 0], "virtual table service, duration from the page, never a price");
  eq(pageServices(page({ items: [], book: { ...SD.book, tbl: "x" } }))!.book!.tbl, 90, "garbage falls back to 90");
  eq(pageServices(page({ items: [], book: { ...SD.book, tbl: 5000 } }))!.book!.tbl, 480, "clamped to 8 hours");
  eq(pageServices(page(SD))!.book!.tbl, null, "a service site has no tbl");
});

Deno.test("payUrl: https only, placeholders filled and encoded, nothing else gets through", () => {
  eq(payUrl("https://pay.example.com/p?a={amount}&r={ref}&c={currency}", { amount: 49.5, ref: "INV-0007", currency: "د.ل" }), "https://pay.example.com/p?a=49.5&r=INV-0007&c=%D8%AF.%D9%84", "filled");
  eq(payUrl("http://pay.example.com/{amount}", { amount: 1, ref: "x" }), null, "http refused");
  eq(payUrl("javascript:alert(1)", { amount: 1, ref: "x" }), null, "javascript: refused");
  eq(payUrl("https://pay.example.com/?r={ref}", { amount: 1, ref: "a&b=1\"><" }), "https://pay.example.com/?r=a%26b%3D1%22%3E%3C", "a hostile ref cannot add parameters or markup");
  eq(payUrl(null, { amount: 1, ref: "x" }), null, "no link");
});

Deno.test("sniffFile: the first bytes must match the declared type (a script renamed .png is refused)", () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  const pdf = new TextEncoder().encode("%PDF-1.7\n...");
  const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
  const html = new TextEncoder().encode("<html><script>alert(1)</script>");
  ok(sniffFile(png, "image/png") && sniffFile(jpg, "image/jpeg") && sniffFile(pdf, "application/pdf") && sniffFile(webp, "image/webp"), "genuine files pass");
  ok(!sniffFile(html, "image/png") && !sniffFile(html, "image/jpeg") && !sniffFile(html, "application/pdf") && !sniffFile(html, "image/webp"), "HTML never passes as any allowed type");
  ok(!sniffFile(png, "application/pdf") && !sniffFile(pdf, "image/png"), "a real file under the wrong type is refused");
  ok(!sniffFile(png, "image/svg+xml") && !sniffFile(new Uint8Array(0), "image/png"), "unknown type / empty refused");
  eq(cleanFileName("../../etc/passwd"), ".._.._etc_passwd", "path separators removed");
  eq(cleanFileName(""), "file", "empty name");
});
