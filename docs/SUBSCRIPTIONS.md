# Subscriptions and codes

## Plans v2 (2026-12-03) — migration `20261203040000_plans_v2.sql` (applied live; `tests/sql/plans_v2.sql` 48/48)

| Plan | Price / month | Sites | Storage | AI | AI edits / month |
|---|---|---|---|---|---|
| Free | 0 | 1 | 1 GB | none: ready templates only (the server refuses AI calls) | 0 |
| Pro | 150 LYD | 2 | 10 GB | yes (300 AI requests / month) | 3 |
| Max | 500 LYD | 5 | 50 GB | yes (1500 AI requests / month) | 20 |
| Custom | 100 LYD per site + 50 LYD per GB + 30 LYD per edit | chosen | chosen | yes (200 AI requests / month per site) | chosen |

- An edit beyond the plan's monthly edits costs the custom plan's per-edit price (30 LYD) and goes through the payment approval
  (switch `edit.require_payment` on the Payments page).
- Publishing is covered by the plan's number of sites (`site_publish_block` → `plan_limit`); a contract can still be required
  (switch `publish.require_contract` on the Contracts page).
- Changing plan: `sub_switch_quote` gives the price difference for the months left; `sub_switch` creates a switch order. The plan
  changes only when an admin confirms the order (`sub_order_confirm`). Downgrades cost nothing and still wait for approval.
- `my_plan()` returns the plan, its limits and the usage (sites, bytes, edits this month) for the billing page and the limits in the app.
- Removed from the admin: the servers page, the pricing rules page and the manual edit-pricing tools (the plans replace them).
- The app falls back to the old behaviour if `my_plan` is missing (for example on a database without this migration).
- Still to do: deploy the new `ai-gateway` (until then the live gateway is the older version, which does not yet refuse AI on the free plan).


The owner sets, for every plan, which **durations** are sold and at what **price**, and creates **codes**:
a free month (or N free months), a percentage off, or an amount off. Customers see it all on **الاشتراك والفواتير** (`#/app/billing`);
the owner manages it on **الاشتراكات** (`#/admin/subs`, sidebar).

## How a customer buys
1. Picks a plan and a duration (the page shows the saving against paying monthly).
2. Optionally types a discount code and presses **تطبيق** to see the new total.
3. **اطلب الاشتراك** → an order (and a pending invoice) is created and every admin gets a notification.
4. Pays by the agreed method (there is no payment gateway; this matches the existing manual-pay flow). The owner presses **تأكيد الدفع**;
   the plan is activated, the invoice is marked paid and the customer is notified.

A **free-month code** needs no payment: the customer types it into the “عندك كود شهر مجاني؟” box (or into a plan's code box) and the plan starts immediately.
A code that brings the total to 0 (e.g. 100 % off) also activates at once, with no invoice.

## What the owner controls
| Where | What |
|---|---|
| الباقات (`#/admin/plans`) | edit every field of every plan: Arabic/English name, monthly price, websites / storage / AI-request limits, a description and your own feature list per language (one feature per line, up to 20), a “most popular” highlight, order, on-sale switch; add a new plan; delete one (refused if it has subscriptions or orders — disable it instead) |
| المدد والأسعار | per plan: add / edit price / disable / delete a duration (1 – 60 months) |
| الأكواد | create (code auto-generated if left empty): type, value, plan (required for free months), max uses, expiry, note; disable / delete (delete only while unused) |
| طلبات الاشتراك | confirm payment or cancel; pending orders show a badge |
| منح اشتراك مباشر | give a customer a plan for N months with no payment (gift / compensation) |

Only the owner (`super_admin`) can edit durations, codes and grants; any admin can confirm or cancel orders.
Each plan still has its own monthly `price` (shown on the public pricing page); the durations are what is actually sold. Migration `20261203020000` adds a 1-month duration at the current price for every paid plan so selling works immediately.

## Rules (enforced in the database, not the browser)
- A code can be used **once per customer**; `max_uses` and `expires_at` are honoured; a disabled code looks unknown.
- A new order replaces the customer's previous pending one and gives its code back; cancelling gives the code back too.
- Buying or redeeming for a plan the customer already has **extends** that subscription instead of starting a second one.
- Code guessing is throttled: 20 attempts / 10 min per customer (errors are returned, not raised, so the counter keeps counting).
- Customers cannot read the code list, cannot insert subscriptions/orders, and cannot confirm their own order (`forbidden`).
- A daily job (`ibtikar-sub-expire`, 02:25 UTC) closes ended subscriptions and warns the customer 7 days before the end (once).
- Existing limits (`enforce_site_limit`, AI request limit, per-project AI budget) already read “active subscription with `ends_at` in the future”, so a granted plan takes effect everywhere.

## Files
- `supabase/migrations/20261203030000_plan_features.sql` — plan description, feature lists, popular flag
- `supabase/migrations/20261203020000_subscriptions_codes.sql` — tables, RLS, RPCs (`sub_quote`, `sub_redeem`, `sub_checkout`, `sub_order_cancel`, `sub_order_confirm`, `sub_admin_grant`, `sub_expire`)
- `tests/sql/subscriptions.sql` — live test, rolls back (run with the Supabase SQL editor; every line must end in `true`)
- `tests/subs.js` — customer + owner screens against the mock backend
- UI: `vSubsCust` / `subAct` (dash chunk), `vSubsAdm` / `subAdmAct` (admin chunk); strings are added lazily (`subL`, `subAL`) so the main bundle does not grow

## Not included (honest limits)
- No online payment gateway: payment is manual and confirmed by an admin. A gateway would need a business account and a custom domain.
- No automatic renewal or card-on-file. When a plan ends the customer is notified and renews by ordering again.
- Prices are shown in USD (`$`) like the rest of the site; the invoice currency is the table default.
