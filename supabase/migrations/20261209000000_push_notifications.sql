-- Background (Web Push) notifications.
--
-- A notification row (public.notifications) is what the bell shows inside the site. This adds the "outside the site" half:
--   1. push_subscriptions: one row per browser/phone that allowed notifications (endpoint + the two keys the push service needs).
--   2. push_subscribe / push_unsubscribe: the only way a signed-in user writes to it (no direct INSERT/UPDATE policy).
--   3. a trigger on notifications that hands every new row to the edge function `push-send` through pg_net.
--      The trigger never blocks or fails the insert: if push is not configured yet it silently does nothing.
--
-- To switch it on, an admin sets three values once (SQL editor), after deploying the function and its VAPID secrets:
--   insert into public.platform_settings (key, value) values
--     ('push.url',        'https://<project-ref>.supabase.co/functions/v1/push-send'),
--     ('push.secret',     '<long random string, the same one the function reads>'),
--     ('public.vapid_key','<VAPID public key>')
--   on conflict (key) do update set value = excluded.value;
-- The VAPID private key and subject are Edge Function secrets (VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT).

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  ua text check (ua is null or char_length(ua) <= 200),
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  fail_count int not null default 0
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
do $$ begin
  create policy ps_sel on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
exception when duplicate_object then null; end $$;
-- deliberately no INSERT / UPDATE / DELETE policy: see push_subscribe / push_unsubscribe

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_ua text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('pushsub:' || uid::text, 3600, 30) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or p_p256dh is null or length(p_p256dh) not between 20 and 200
     or p_auth is null or length(p_auth) not between 8 and 100 then
    return jsonb_build_object('ok', false, 'error', 'bad_subscription');
  end if;
  -- the same browser signing in as another user moves the subscription to that user
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, ua)
    values (uid, p_endpoint, p_p256dh, p_auth, left(p_ua, 200))
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
      ua = excluded.ua, fail_count = 0;
  -- keep the 10 newest devices per user
  delete from public.push_subscriptions where user_id = uid and id not in (
    select id from public.push_subscriptions where user_id = uid order by created_at desc limit 10);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  delete from public.push_subscriptions where user_id = uid and endpoint = p_endpoint;
  return jsonb_build_object('ok', true);
end $$;

-- every new notification is handed to the edge function (fire and forget; never blocks the insert)
create or replace function public.notifications_push() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare u text; s text;
begin
  if not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then return new; end if;
  select value into u from public.platform_settings where key = 'push.url';
  select value into s from public.platform_settings where key = 'push.secret';
  if coalesce(u, '') = '' or coalesce(s, '') = '' then return new; end if;
  perform net.http_post(
    url := u,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s),
    body := jsonb_build_object('id', new.id, 'user_id', new.user_id, 'type', new.type, 'title', new.title, 'body', new.body),
    timeout_milliseconds := 5000);
  return new;
exception when others then
  return new;
end $$;
create or replace trigger notifications_push_trg after insert on public.notifications
  for each row execute function public.notifications_push();

revoke all on function public.push_subscribe(text, text, text, text) from public, anon;
revoke all on function public.push_unsubscribe(text) from public, anon;
revoke all on function public.notifications_push() from public, anon, authenticated;
grant execute on function public.push_subscribe(text, text, text, text) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;
