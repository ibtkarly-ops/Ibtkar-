// Pure checks for orders placed from a customer's published site. The visitor's browser only says WHICH items and HOW MANY;
// names and prices are taken from the published page itself, so a tampered cart cannot change a price.
export type PageItem = { n: string; c?: string; p?: string; d?: string };

/** Items + currency of the PUBLISHED page (its site-data JSON block); null when the page has none. */
export function siteItems(html: string): { items: PageItem[]; cur: string } | null {
  const m = /<script[^>]*id=["']site-data["'][^>]*>([\s\S]*?)<\/script>/i.exec(String(html ?? ""));
  if (!m) return null;
  try {
    const d = JSON.parse(m[1]);
    const items = (Array.isArray(d.items) ? d.items : []).filter((i: any) => i && typeof i.n === "string" && i.n.trim()).slice(0, 200);
    return { items, cur: typeof d.cur === "string" ? d.cur.slice(0, 8) : "" };
  } catch { return null; }
}

/** First number in a price ("50 د.ل", "٥٠", "1,250", "١٬٢٥٠", "١٢٫٥") or NaN. Must read prices exactly like the published page does. */
export function num(p: unknown): number {
  const s = String(p ?? "")
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/٫/g, ".")
    .replace(/[,٬]/g, "");
  const m = s.match(/[0-9]+(?:\.[0-9]+)?/);
  return m ? parseFloat(m[0]) : NaN;
}
export const itemKey = (n: unknown) => String(n ?? "").trim().toLowerCase();

/** The cart re-priced from the page: unknown items dropped, duplicates merged away, quantities 1..99. */
export function priceCart(cart: unknown, page: { items: PageItem[]; cur: string }) {
  const byKey = new Map(page.items.map((i) => [itemKey(i.n), i]));
  const lines: { n: string; q: number; p: string }[] = [];
  const seen = new Set<string>();
  let total = 0, any = false;
  for (const x of Array.isArray(cart) ? cart.slice(0, 50) : []) {
    const k = itemKey((x as any)?.n), it = byKey.get(k);
    if (!it || seen.has(k)) continue;
    seen.add(k);
    const q = Math.max(1, Math.min(99, Math.floor(Number((x as any)?.q) || 1)));
    lines.push({ n: it.n.slice(0, 80), q, p: String(it.p ?? "").slice(0, 30) });
    const v = num(it.p);
    if (!isNaN(v)) { total += v * q; any = true; }
  }
  return { lines, total: any ? Math.round(total * 100) / 100 : null, currency: page.cur || null };
}

export const cleanText = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
export const cleanRef = (v: unknown) => (typeof v === "string" && /^[A-Z0-9]{2,16}$/.test(v) ? v : "");
export const cleanSid = (v: unknown) => (typeof v === "string" && /^[a-z0-9]{8,32}$/.test(v) ? v : "");
/** The stock a visitor may see: only tracked items (qty set), keyed like the cart. */
export const publicStock = (rows: { item_key: string; qty: number | null }[]) =>
  Object.fromEntries(rows.filter((r) => r.qty !== null && r.qty !== undefined).map((r) => [r.item_key, Math.max(0, Number(r.qty))]));
