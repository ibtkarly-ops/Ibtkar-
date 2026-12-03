// deno test --no-check tests/support.test.ts
import { actionFor, cleanActions, diagnose, fallbackReply } from "../supabase/functions/ai-gateway/support.ts";

function eq(a: unknown, b: unknown, msg: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}\n got  ${JSON.stringify(a)}\n want ${JSON.stringify(b)}`);
}
const old = new Date(Date.now() - 30 * 60_000).toISOString();

Deno.test("diagnosis comes from the platform's records, most urgent first", () => {
  const f = diagnose([
    { id: "a", name: "متجر", status: "draft", block: "contract_pending", contract: "sent", deploy: null, edits: [{ status: "paid", final_price: 20 }], domains: [{ hostname: "shop.ly", status: "pending" }] },
    { id: "b", name: "مطعم", status: "published", block: null, deploy: { status: "failed", log: "verify timeout" } },
    { id: "c", name: "شركة", status: "draft", block: null, deploy: { status: "building", created_at: old } },
  ], { used: 50, limit: 50 });
  eq(f.map((x) => x.code), ["deploy_failed", "deploy_stuck", "contract_pending", "edit_ready", "domain_pending", "quota_used"], "order");
  eq(f[0].detail, "verify timeout", "log kept as detail");
});

Deno.test("a healthy site has no findings; a draft with no block is 'not published'", () => {
  eq(diagnose([{ id: "a", name: "x", status: "published", block: null, deploy: { status: "live", verified_live: true } }]), [], "healthy");
  eq(diagnose([{ id: "a", name: "x", status: "draft", block: null, deploy: null }]).map((x) => x.code), ["not_published"], "draft");
});

Deno.test("every finding maps to a fixed, safe button", () => {
  eq(actionFor({ site: "a", name: "", code: "deploy_failed" }), { type: "republish", site: "a" }, "republish");
  eq(actionFor({ site: "a", name: "", code: "contract_pending" }), { type: "open_contract", site: "a" }, "contract");
  eq(actionFor({ site: "a", name: "", code: "plan_limit" }), { type: "open_billing" }, "beyond the plan: open the plans page");
  eq(actionFor({ site: "", name: "", code: "quota_used" }), null, "nothing to click");
});

Deno.test("the model can only pick known buttons for the customer's own sites (max 3, no duplicates)", () => {
  const a = cleanActions([
    { type: "republish", site: "a" }, { type: "republish", site: "a" }, { type: "delete_site", site: "a" }, { type: "open_edits", site: "someone-else" },
    { type: "human" }, { type: "open_items", site: "b" }, { type: "open_site", site: "b" },
  ], ["a", "b"]);
  eq(a, [{ type: "republish", site: "a" }, { type: "human" }, { type: "open_items", site: "b" }], "cleaned");
  eq(cleanActions("run rm -rf", ["a"]), [], "junk");
  eq(cleanActions([{ type: "open_billing" }], ["a"]), [{ type: "open_billing" }], "the plans page needs no site");
});

Deno.test("no AI: the diagnosis itself is a full answer (Arabic and English) with its buttons", () => {
  const f = diagnose([{ id: "a", name: "متجر", status: "draft", block: "contract_pending", deploy: null }]);
  const ar = fallbackReply(f), en = fallbackReply(f, true);
  eq(/متجر/.test(ar.reply) && /العقد/.test(ar.reply), true, "arabic");
  eq(/contract/.test(en.reply), true, "english");
  eq(ar.actions, [{ type: "open_contract", site: "a" }], "button");
  eq(fallbackReply([]).actions, [{ type: "human" }], "nothing found: offer a person");
});
