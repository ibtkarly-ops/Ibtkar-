// deno test --no-check tests/editprice.test.ts
// The price of an AI edit is computed by the server from WHAT CHANGED, never by the model or the browser.
import { DEFAULT_RULES, changed, diffScope, levelFor, priceEdit } from "../supabase/functions/ai-gateway/editprice.ts";
import { applyPatch, cleanBookingFields, cleanCopy, cleanItems, cleanPatch, mergeDraft, mergeItems } from "../supabase/functions/ai-gateway/spec.ts";

function eq(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}\n got  ${JSON.stringify(a)}\n want ${JSON.stringify(b)}`);
}
const IMG = "https://fake.supabase.co/storage/v1/object/public/site-assets/s1/a.webp";
const img = (u: unknown) => typeof u === "string" && u.startsWith("https://fake.supabase.co/storage/v1/object/public/site-assets/");
const BRIEF = { name: "الملكي", type: "store", phone: "0912345678", color: "#2433ff", copy: { hero: { t: "مرحبا", s: "نص" }, about: "من نحن" }, banners: [{ t: "عرض" }] };
const ITEMS = [{ n: "عطر", c: "عطور", p: "50", d: "" }, { n: "بخور", c: "", p: "", d: "" }, { n: "مسك", c: "", p: "20", d: "", img: IMG }];

Deno.test("nothing changed = free and not a proposal", () => {
  const s = diffScope({ brief: BRIEF, items: ITEMS }, { brief: { ...BRIEF }, items: null });
  eq(changed(s), false, "no change");
  eq(priceEdit(s, DEFAULT_RULES, 10), { total: 0, lines: [] }, "minimum is not charged for nothing");
});

Deno.test("one text change + one colour change: two lines, unit prices from the rules", () => {
  const after = { ...BRIEF, color: "#16a34a", copy: { ...BRIEF.copy, hero: { t: "أهلاً", s: "نص" } } };
  const s = diffScope({ brief: BRIEF, items: ITEMS }, { brief: after, items: null });
  eq([s.text, s.design, s.contact, s.item_add], [1, 1, 0, 0], "scope");
  const p = priceEdit(s, { text: { unit: 7, cap: 5 }, design: { unit: 40, cap: 1 } }, 0);
  eq(p.total, 47, "7 + 40");
  eq(p.lines.map((l) => l.kind), ["text", "design"], "lines");
});

Deno.test("items: add / change / remove are counted by name; caps stop runaway prices; minimum applies", () => {
  const after = [{ n: "عطر", c: "عطور", p: "55", d: "" }, { n: "مسك", c: "", p: "20", d: "", img: IMG }, ...Array.from({ length: 30 }, (_, i) => ({ n: "جديد " + i, c: "", p: "", d: "" }))];
  const s = diffScope({ brief: BRIEF, items: ITEMS }, { brief: BRIEF, items: after });
  eq([s.item_add, s.item_change, s.item_remove], [30, 1, 1], "30 added, 1 changed (price), 1 removed");
  const p = priceEdit(s, DEFAULT_RULES, 0);
  eq(p.lines.find((l) => l.kind === "item_add")!.amount, 20 * 5, "adds capped at 20 x 5");
  eq(p.total, 100 + 3 + 2, "total");
  eq(priceEdit({ ...s, item_add: 0, item_remove: 0 }, DEFAULT_RULES, 10).total, 10, "a 3 LYD edit is raised to the 10 LYD minimum");
});

Deno.test("a full redesign replaces the design line (not charged twice); contact and banner counts", () => {
  const after = { ...BRIEF, color: "#000000", phone: "0921111111", wa: "0921111111", banners: [{ t: "عرض" }, { t: "جديد" }] };
  const s = diffScope({ brief: BRIEF, items: ITEMS }, { brief: after, items: null, redesign: true });
  eq([s.redesign, s.design, s.contact, s.banner], [1, 0, 2, 1], "scope");
  eq(priceEdit(s, DEFAULT_RULES, 0).total, 80 + 2 * 5 + 15, "redesign 80 + contact 10 + banner 15");
});

Deno.test("negative or junk rules never produce a negative or NaN price", () => {
  const s = diffScope({ brief: BRIEF, items: ITEMS }, { brief: { ...BRIEF, color: "#111111" }, items: null });
  const p = priceEdit(s, { design: { unit: -50 as number, cap: 1 } }, 0);
  eq(p.total, 0, "negative unit clamped to 0");
  const q = priceEdit(s, { design: { unit: Number("x"), cap: null } }, 0);
  eq(q.total, 0, "NaN unit = 0");
});

Deno.test("levels follow the auto-approval threshold", () => {
  eq([levelFor(0, 100), levelFor(100, 100), levelFor(101, 100), levelFor(300, 100), levelFor(301, 100)], ["simple", "simple", "medium", "medium", "advanced"], "levels");
});

Deno.test("cleanPatch keeps only validated parts (stored proposals are re-applied without trusting the model again)", () => {
  const p = cleanPatch({ brief: { color: "red", phone: "x", name: "" , tag: "جديد" }, copy: { hero: { t: "ع" } }, items: [{ n: "أ", img: "https://evil/x.png" }], banners: [{ t: "ب", u: "javascript:x" }], dna: { hero: "mesh", bad: "<b>" }, custom_css: "a{b:c}</style>", evil: 1, redesign: "yes" }, img);
  eq(p.brief, { tag: "جديد" }, "invalid colour/phone/empty name dropped");
  eq(p.items, [{ n: "أ", c: "", p: "", d: "" }], "foreign image dropped");
  eq(p.banners, [{ t: "ب" }], "unsafe link dropped");
  eq(p.dna, { hero: "mesh" }, "dna shape-checked");
  eq(/[<>]/.test(p.custom_css), false, "css cannot close the style tag");
  eq("evil" in p || "redesign" in p, false, "unknown keys and non-true redesign dropped");
  const twice = cleanPatch(p, img);
  eq(twice, p, "idempotent");
  const res = applyPatch({ brief: BRIEF, items: ITEMS }, p, img);
  eq(res.brief.tag, "جديد", "applies");
});

Deno.test("mergeItems: the AI's add/change/remove are replayed on the CURRENT list, hand edits made since are kept", () => {
  const base = ITEMS;
  const patched = [{ n: "عطر", c: "عطور", p: "60", d: "" }, { n: "مسك", c: "", p: "20", d: "", img: IMG }, { n: "عود", c: "", p: "90", d: "" }];   // change عطر, remove بخور, add عود
  const current = [{ n: "عطر", c: "عطور", p: "50", d: "وصف كتبه المالك" }, { n: "بخور", c: "", p: "", d: "" }, { n: "مسك", c: "", p: "25", d: "" }, { n: "زيت", c: "", p: "5", d: "" }];
  const out = mergeItems(base, patched, current);
  eq(out.map((x) => x.n), ["عطر", "مسك", "زيت", "عود"], "بخور removed, زيت (added by hand) kept, عود appended");
  eq(out.find((x) => x.n === "عطر")!.p, "60", "the AI's change wins on the item it changed");
  eq(out.find((x) => x.n === "مسك")!.p, "25", "an item the AI did not touch keeps the owner's later edit");
  eq(mergeItems(base, patched, base).map((x) => x.n), ["عطر", "مسك", "عود"], "no hand edits = same as the patch");
  const gone = mergeItems(base, patched, current.filter((x) => x.n !== "عطر"));
  eq(gone.some((x) => x.n === "عطر"), false, "an item the owner deleted meanwhile is not resurrected by a change");
});

Deno.test("services: booking rules are validated, never invented; whole week set at once", () => {
  eq(cleanBookingFields({ bk_from: "9:00", bk_to: "17:30", bk_step: "30", bk_cap: "2", bk_lead: "1", bk_ahead: "30", bk_quote: "1", bk_days: "0,1,2,3,4" }),
    { bk_from: "09:00", bk_to: "17:30", bk_step: "30", bk_cap: "2", bk_lead: "1", bk_ahead: "30", bk_quote: "1", bk_d0: "1", bk_d1: "1", bk_d2: "1", bk_d3: "1", bk_d4: "1", bk_d5: "", bk_d6: "" }, "normal rules");
  eq(cleanBookingFields({}), {}, "nothing said = nothing set");
  eq(cleanBookingFields({ bk_from: "25:00", bk_to: "abc", bk_step: "7", bk_tz: "Mars/Base", bk_off: "x,2030-02-03", bk_cap: 999 }),
    { bk_cap: "50", bk_off: "2030-02-03" }, "bad times, steps and zones are dropped; numbers are clamped");
  eq(cleanBookingFields({ bk_days: [6, "5", 9, -1, "x"] }), { bk_d0: "", bk_d1: "", bk_d2: "", bk_d3: "", bk_d4: "", bk_d5: "1", bk_d6: "1" }, "day list from an array");
  const p = cleanPatch({ brief: { tag: "x", bk_from: "08:00", bk_to: "16:00", bk_evil: "1" } }, img);
  eq(p.brief, { tag: "x", bk_from: "08:00", bk_to: "16:00" }, "a patch may carry booking rules, only known keys");
});

Deno.test("services: item duration and options survive cleaning, merging and pricing; a change to them is a real change", () => {
  const it = cleanItems([{ n: "قص شعر", p: "30", m: "45 دقيقة", o: [{ n: "غسيل", p: "10" }, { n: "", p: "5" }], d: "d" }, { n: "س", m: 3 }, { n: "ص", m: "٦٠" }], img);
  eq(it[0], { n: "قص شعر", c: "", p: "30", d: "d", m: 45, o: [{ n: "غسيل", p: "10" }] }, "minutes and priced options");
  eq("m" in it[1], false, "a duration under 5 minutes is not a duration");
  eq(it[2].m, 60, "Arabic-Indic digits");
  const before = [{ n: "قص", c: "", p: "30", d: "", m: 30 }], after = [{ n: "قص", c: "", p: "30", d: "", m: 45 }];
  eq(diffScope({ brief: BRIEF, items: before }, { brief: BRIEF, items: after }).item_change, 1, "a longer service is priced as an item change");
  const merged = mergeItems(before, after, before);
  eq(merged[0].m, 45, "the AI's duration change is replayed");
  const withOpt = [{ n: "قص", c: "", p: "30", d: "", m: 30, o: [{ n: "غسيل", p: "10" }] }];
  eq(diffScope({ brief: BRIEF, items: before }, { brief: BRIEF, items: withOpt }).item_change, 1, "adding an option is a change");
  const b1 = { ...BRIEF, bk_from: "09:00" }, b2 = { ...BRIEF, bk_from: "10:00" };
  eq(diffScope({ brief: b1, items: null }, { brief: b2, items: null }).text, 1, "changing the booking hours is one text-sized change");
  eq(changed(diffScope({ brief: b1, items: null }, { brief: { ...b1 }, items: null })), false, "same rules = free");
});

Deno.test("services: the chat draft keeps the type and the owner's own booking rules; no closing band or filler is accepted from the AI", () => {
  const d = mergeDraft({}, { brief: { name: "صالون", phone: "0912345678", type: "services", bk_days: "0,1,2", bk_from: "10:00", bk_to: "18:00", bk_quote: "1" }, items: [{ n: "صبغة", p: "80", m: 90 }] }, img);
  eq(d.brief.type, "services", "services is a site type");
  eq([d.brief.bk_from, d.brief.bk_to, d.brief.bk_d0, d.brief.bk_d3, d.brief.bk_quote], ["10:00", "18:00", "1", "", "1"], "booking rules from the chat");
  eq(d.items[0].m, 90, "duration from the chat");
  const c = cleanCopy({ hero: { t: "أهلاً", s: "x" }, band: { t: "اتصل الآن", s: "عرض" } }, img);
  eq("band" in c, false, "the engine renders no closing band, so none is accepted");
});
