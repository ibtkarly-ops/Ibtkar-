-- Paid add-on services a customer can ask the platform to arrange: a domain name or a business mailbox.
-- A request is only a request (no automatic purchase): staff see it in the admin queue (#/admin/services), arrange it,
-- and move it through new -> in_progress -> done / rejected.
-- Prices live in platform_settings (public.price_domain, public.price_email) so they can be changed without a deploy.

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('domain', 'email')),
  website_id uuid references public.websites(id) on delete set null,
  wanted text not null check (char_length(wanted) between 3 and 120),   -- the domain (shop.ly) or the mailbox (info@shop.ly)
  notes text check (notes is null or char_length(notes) <= 500),
  price numeric(10, 2) not null default 0,                               -- filled by the trigger below, never by the client
  currency text not null default 'LYD',
  status text not null default 'new' check (status in ('new', 'in_progress', 'done', 'rejected')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists service_requests_user_idx on public.service_requests (user_id, created_at desc);
create index if not exists service_requests_status_idx on public.service_requests (status, created_at desc);

alter table public.service_requests enable row level security;
do $$ begin
  create policy sr_sel on public.service_requests for select to authenticated
    using (user_id = (select auth.uid()) or public.is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sr_ins on public.service_requests for insert to authenticated
    with check (user_id = (select auth.uid()) and status = 'new');
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sr_upd on public.service_requests for update to authenticated
    using (public.is_admin()) with check (public.is_admin());
exception when duplicate_object then null; end $$;

-- the price is taken from the settings at insert time; the owner and the first status can not be chosen by the client
create or replace function public.service_request_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare p numeric;
begin
  new.user_id := auth.uid();
  new.status := 'new';
  new.admin_note := null;
  select nullif(value, '')::numeric into p from public.platform_settings where key = 'public.price_' || new.kind;
  new.price := coalesce(p, case new.kind when 'domain' then 40 else 10 end);
  if new.website_id is not null and not exists (select 1 from public.websites w where w.id = new.website_id and w.owner_id = new.user_id) then
    new.website_id := null;
  end if;
  if (select count(*) from public.service_requests r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
create or replace trigger service_request_ins before insert on public.service_requests
  for each row execute function public.service_request_before_insert();

create or replace function public.service_request_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create or replace trigger service_request_upd before update on public.service_requests
  for each row execute function public.service_request_touch();

insert into public.platform_settings (key, value) values
  ('public.price_domain', '40'),
  ('public.price_email', '10'),
  ('public.svc_khatm', 'soon')
on conflict (key) do nothing;
