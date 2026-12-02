// deno test --no-check tests/orders.test.ts
import { cleanRef, cleanSid, num, priceCart, publicStock, siteItems } from "../supabase/functions/orders/logic.ts";
import { cleanEvent } from "../supabase/functions/track/logic.ts";

function eq(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}\n got  ${JSON.stringify(a)}\n want ${JSON.stringify(b)}`);
}
const PAGE = `<html><body><section id="items"><div id="items-list"></div></section><script type="application/json" id="site-data">${JSON.stringify({ cur: "د.ل", items: [{ n: "عطر العود", p: "50" }, { n: "بخور", p: "" }, { n: "مسك", p: "٢٠ د.ل" }] })}</script></body></html>`;

Deno.test("the published page is the price list", () => {
  const p = siteItems(PAGE)!;
  eq(p.items.map((i) => i.n), ["عطر العود", "بخور", "مسك"], "items");
  eq(p.cur, "د.ل", "currency");
  eq(siteItems("<html>no data</html>"), null, "no site-data");
  eq(siteItems('<script id="site-data">{broken</script>'), null, "broken json");
});

Deno.test("a tampered cart cannot change prices; unknown items dropped; quantities clamped; duplicates ignored", () => {
  const p = siteItems(PAGE)!;
  const r = priceCart([{ n: " عطر العود ", q: 2, p: "1" }, { n: "مسك", q: 500 }, { n: "free iphone", q: 1 }, { n: "عطر العود", q: 9 }, { n: "بخور", q: -3 }], p);
  eq(r.lines, [{ n: "عطر العود", q: 2, p: "50" }, { n: "مسك", q: 99, p: "٢٠ د.ل" }, { n: "بخور", q: 1, p: "" }], "lines from the page");
  eq(r.total, 2 * 50 + 99 * 20, "total from page prices (Arabic digits read)");
  eq(r.currency, "د.ل", "currency");
  eq(priceCart("nope", p).lines, [], "junk cart");
  eq(priceCart([{ n: "بخور", q: 1 }], p).total, null, "no numeric price = no total");
});

Deno.test("small helpers", () => {
  eq([num("1,250.5"), num("٥٠"), isNaN(num("اتصل"))], [1250.5, 50, true], "num");
  eq([cleanRef("AB12CD"), cleanRef("<x>"), cleanSid("abcdefgh12"), cleanSid("SHORT")], ["AB12CD", "", "abcdefgh12", ""], "ref/sid");
  eq(publicStock([{ item_key: "عطر", qty: 3 }, { item_key: "بخور", qty: null }, { item_key: "مسك", qty: 0 }]), { "عطر": 3, "مسك": 0 }, "only tracked items are public");
});

Deno.test("track: only known journey events, bounded values, anonymous session ids", () => {
  eq(cleanEvent({}), { ev: "view", item: null, value: null, sid: null }, "default view");
  eq(cleanEvent({ ev: "add_to_cart", item: " عطر ", value: 50, sid: "abcdefgh12" }), { ev: "add_to_cart", item: "عطر", value: 50, sid: "abcdefgh12" }, "add");
  eq(cleanEvent({ ev: "drop_table" }), null, "unknown event dropped");
  eq(cleanEvent({ ev: "order_sent", value: -5, sid: "x" }), { ev: "order_sent", item: null, value: null, sid: null }, "negative value and bad sid dropped");
  eq(cleanEvent({ ev: "view", item: "x" })!.item, null, "a view has no item");
});
