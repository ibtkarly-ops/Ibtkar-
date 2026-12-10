// Price of an AI edit, computed by the server from WHAT CHANGED (never by the model, never by the browser).
// diffScope compares the site spec before/after the AI patch; priceEdit turns that into a breakdown with the
// Super Admin's unit prices (table edit_price_rules). Pure functions so they can be tested without a database.

export type Spec2 = { brief: Record<string, any>; items: any[] | null };
export type Scope = {
  text: number; contact: number; design: number; css: number; redesign: number;
  item_add: number; item_change: number; item_remove: number; banner: number; section: number;
};
export type Rule = { unit: number; cap: number | null };
export type Line = { kind: keyof Scope; units: number; unit: number; amount: number };

const TEXT_BRIEF = ["name", "tag", "desc", "usp", "banner", "cur"];
const CONTACT = ["phone", "wa", "email", "addr", "hours", "ig", "fb", "tt", "tg"];
const DESIGN_BRIEF = ["color", "lang", "bg", "motion", "float"];
const BOOKING_BRIEF = ["bk_from", "bk_to", "bk_step", "bk_cap", "bk_lead", "bk_ahead", "bk_quote", "bk_tz", "bk_off", "bk_d0", "bk_d1", "bk_d2", "bk_d3", "bk_d4", "bk_d5", "bk_d6"];
const TEXT_COPY = ["hero", "about", "items_title", "highlights", "why", "steps", "faq"];

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const norm = (s: unknown) => String(s ?? "").trim().toLowerCase();

/** How many entries differ between two arrays (position by position, plus the length difference). */
function arrayDelta(a: any[], b: any[]): number {
  let n = Math.abs(a.length - b.length);
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (!same(a[i], b[i])) n++;
  return n;
}

export function diffScope(before: Spec2, after: Spec2 & { redesign?: boolean }): Scope {
  const b0 = before.brief ?? {}, b1 = after.brief ?? {};
  const c0 = b0.copy ?? {}, c1 = b1.copy ?? {};
  const s: Scope = { text: 0, contact: 0, design: 0, css: 0, redesign: 0, item_add: 0, item_change: 0, item_remove: 0, banner: 0, section: 0 };
  for (const k of TEXT_BRIEF) if (!same(b0[k], b1[k])) s.text++;
  for (const k of TEXT_COPY) if (!same(c0[k], c1[k])) s.text++;
  if (BOOKING_BRIEF.some((k) => !same(b0[k] ?? "", b1[k] ?? ""))) s.text++;              // booking rules: one text-sized change
  for (const k of CONTACT) if (!same(b0[k], b1[k])) s.contact++;
  if (DESIGN_BRIEF.some((k) => !same(b0[k], b1[k])) || !same(b0.dna, b1.dna)) s.design = 1;
  if (!same(b0.custom_css, b1.custom_css)) s.css = 1;
  if (after.redesign) { s.redesign = 1; s.design = 0; }          // a full redesign already includes the visual change
  s.banner = arrayDelta(arr(b0.banners), arr(b1.banners));
  s.section = arrayDelta(arr(c0.sections), arr(c1.sections));
  if (after.items) {                                             // null = items untouched
    const old = new Map(arr(before.items).map((x) => [norm(x?.n), x]));
    const neu = new Map(arr(after.items).map((x) => [norm(x?.n), x]));
    for (const [k, x] of neu) {
      if (!old.has(k)) s.item_add++;
      else { const o = old.get(k); if (!same([o?.c, o?.p, o?.d, o?.m, o?.o, o?.img], [x?.c, x?.p, x?.d, x?.m, x?.o, x?.img])) s.item_change++; }
    }
    for (const k of old.keys()) if (!neu.has(k)) s.item_remove++;
  }
  return s;
}

export const DEFAULT_RULES: Record<keyof Scope, Rule> = {
  text: { unit: 10, cap: 5 }, contact: { unit: 5, cap: 4 }, design: { unit: 30, cap: 1 }, css: { unit: 20, cap: 1 },
  redesign: { unit: 80, cap: 1 }, item_add: { unit: 5, cap: 20 }, item_change: { unit: 3, cap: 20 }, item_remove: { unit: 2, cap: 20 },
  banner: { unit: 15, cap: 6 }, section: { unit: 25, cap: 4 },
};

/** Breakdown + total. Units above a rule's cap are not charged; a minimum applies only when something changed. */
export function priceEdit(scope: Scope, rules: Partial<Record<keyof Scope, Rule>>, minimum = 0): { total: number; lines: Line[] } {
  const lines: Line[] = [];
  for (const kind of Object.keys(scope) as (keyof Scope)[]) {
    const units = Math.max(0, Math.floor(Number(scope[kind]) || 0));
    if (!units) continue;
    const r = rules[kind] ?? DEFAULT_RULES[kind];
    const unit = Math.max(0, Number(r.unit) || 0), cap = r.cap == null ? units : Math.max(0, Math.floor(Number(r.cap)));
    const charged = Math.min(units, cap);
    lines.push({ kind, units, unit, amount: Math.round(charged * unit * 100) / 100 });
  }
  let total = lines.reduce((a, l) => a + l.amount, 0);
  if (lines.length && total < minimum) total = minimum;
  return { total: Math.round(total * 100) / 100, lines };
}

export const changed = (s: Scope) => Object.values(s).some((v) => v > 0);

/** simple / medium / advanced from the total versus the auto-approval threshold (modification_requests.level). */
export function levelFor(total: number, autoMax: number): "simple" | "medium" | "advanced" {
  if (total <= autoMax) return "simple";
  return total <= autoMax * 3 ? "medium" : "advanced";
}
