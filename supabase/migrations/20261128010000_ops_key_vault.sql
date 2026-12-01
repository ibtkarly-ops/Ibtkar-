-- The operations centre's encryption key, generated inside the database (never printed, never returned to any client).
-- Weaker than an edge-function secret: key and ciphertext live in the same project. Adding the OPS_ENC_KEY edge secret later takes over for NEW servers
-- (ciphertexts are tagged v1:vault: / v1:env:, so old servers keep working).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'ops_enc_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'base64'), 'ops_enc_key', 'AES-256 key for ops_server_secrets (generated in SQL)');
  end if;
end $$;

create or replace function public.ops_get_key() returns text
language sql security definer set search_path to 'public', 'vault' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'ops_enc_key' limit 1;
$$;
revoke all on function public.ops_get_key() from public, anon, authenticated;
grant execute on function public.ops_get_key() to service_role;

-- health sweep every 5 minutes (the anon JWT only gets past the function gateway; the shared cron secret authorises the sweep itself)
-- select cron.schedule('ibtikar-ops-health', '*/5 * * * *', $cmd$ select net.http_post(url := 'https://<project>.supabase.co/functions/v1/ops-ai', headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer <anon key>','x-cron-secret',(select value from public.platform_settings where key='cron.secret')), body := '{"action":"health"}'::jsonb, timeout_milliseconds := 55000); $cmd$);
