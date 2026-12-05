-- Bot wallet, accounts, top-ups (applied live via MCP; edge functions bot-connect / bot-webhook deployed separately)
-- See Supabase project for full definitions of: bot_wallets, bot_ledger, bot_accounts, bot_secrets, bot_topups,
-- bot_topup_request(), bot_topup_review(), bot_charge() (service role only).
insert into public.platform_settings(key,value) values ('public.bot_price','0.5') on conflict (key) do nothing;
