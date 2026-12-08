-- App add-on for Pro (1 app, 100 LYD/mo) and Max (3 apps, 250 LYD/mo); applied live via MCP.
-- Defines: plans.app_addon_count/app_addon_price, table app_addons (+RLS), _app_addon_count(),
-- can_build_apps() (now also true with an active add-on), guard_app_insert() (enforces the app limit),
-- app_addon_request/receipt/review/cancel(), my_apps_quota().
update public.plans set app_addon_count = 1, app_addon_price = 100 where code = 'pro';
update public.plans set app_addon_count = 3, app_addon_price = 250 where code = 'max';
