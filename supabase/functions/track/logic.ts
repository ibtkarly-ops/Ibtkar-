// Pure validation of an untrusted analytics beacon (kept apart so it can be unit tested without the server).
export const EVENTS = ["view", "item_view", "add_to_cart", "remove_from_cart", "checkout_start", "order_sent"];

/** What may be stored from an untrusted beacon (null = drop it). */
export function cleanEvent(b: any): { ev: string; item: string | null; value: number | null; sid: string | null } | null {
  const ev = b?.ev == null ? "view" : String(b.ev);
  if (!EVENTS.includes(ev)) return null;
  const item = ev === "view" || b?.item == null ? null : String(b.item).trim().slice(0, 80) || null;
  const v = Number(b?.value);
  const value = Number.isFinite(v) && v >= 0 && v <= 10_000_000 ? Math.round(v * 100) / 100 : null;
  const sid = typeof b?.sid === "string" && /^[a-z0-9]{8,32}$/.test(b.sid) ? b.sid : null;
  return { ev, item, value, sid };
}
