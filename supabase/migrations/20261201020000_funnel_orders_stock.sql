-- Phase B + E: visitor journey events and a real orders + stock module for customer sites. Additive only.

-- B) the visitor journey: one row per event (view / saw the items / added / removed / opened the cart / sent the order)
alter table public.site_events
  add column if not exists event text not null default 'view',
  add column if not exists item text,
  add column if not exists value numeric(12,2),
  add column if not exists session text;
do $$ begin
  alter table public.site_events add constraint site_events_event_check check (event in ('view','item_view','add_to_cart','remove_from_cart','checkout_start','order_sent'));
exception when duplicate_object then null; end $$;
create index if not exists idx_site_events_funnel on public.site_events(website_id, event, created_at desc);

-- E) orders placed from a customer's site. Visitors never write here directly: the public "orders" function validates the
--    order against the PUBLISHED page (names and prices come from the site, not from the visitor) and calls place_order.
create table if not exists public.site_orders (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  order_no integer not null,
  ref text,
  customer_name text, customer_phone text, note text,
  items jsonb not null,
  total numeric(12,2),
  currency text,
  status text not null default 'new' check (status in ('new','confirmed','preparing','delivered','cancelled')),
  stock_short boolean not null default false,
  session text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (website_id, order_no)
);
create index if not exists site_orders_site_idx on public.site_orders(website_id, created_at desc);
alter table public.site_orders enable row level security;
do $$ begin
  create policy so_sel on public.site_orders for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
-- the owner only moves the status; everything the customer sent stays as it was
create or replace function public.so_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and (new.website_id, new.order_no, new.items, new.total, new.customer_name, new.customer_phone, new.note, new.ref, new.created_at)
     is distinct from (old.website_id, old.order_no, old.items, old.total, old.customer_name, old.customer_phone, old.note, old.ref, old.created_at) then
    raise exception 'order_fields_locked';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_so_guard on public.site_orders;
create trigger trg_so_guard before update on public.site_orders for each row execute function public.so_guard();
revoke all on function public.so_guard() from public, anon, authenticated;
do $$ begin
  create policy so_upd on public.site_orders for update to authenticated using (public.owns_website(website_id)) with check (public.owns_website(website_id));
exception when duplicate_object then null; end $$;

-- stock per item (key = the item name, trimmed and lower-cased); no row or qty null = not tracked (unlimited)
create table if not exists public.site_stock (
  website_id uuid not null references public.websites(id) on delete cascade,
  item_key text not null check (length(item_key) between 1 and 80),
  qty integer check (qty is null or (qty >= 0 and qty <= 1000000)),
  updated_at timestamptz not null default now(),
  primary key (website_id, item_key)
);
alter table public.site_stock enable row level security;
do $$ begin
  create policy ss_sel on public.site_stock for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;

create or replace function public.set_stock(p_site uuid, p_items jsonb) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare r jsonb; n integer := 0; k text; q integer;
begin
  if not public.owns_website(p_site) then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then raise exception 'bad_items'; end if;
  for r in select * from jsonb_array_elements(p_items) loop
    k := lower(btrim(coalesce(r->>'n', '')));
    if k = '' or length(k) > 80 then continue; end if;
    q := case when r->>'q' is null or r->>'q' = '' then null else (r->>'q')::integer end;
    if q is not null and (q < 0 or q > 1000000) then raise exception 'bad_qty'; end if;
    insert into public.site_stock(website_id, item_key, qty, updated_at) values (p_site, k, q, now())
    on conflict (website_id, item_key) do update set qty = excluded.qty, updated_at = now();
    n := n + 1;
  end loop;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'stock.set', 'site_stock', jsonb_build_object('site', p_site, 'items', n));
  return n;
end $$;
revoke all on function public.set_stock(uuid, jsonb) from public, anon;
grant execute on function public.set_stock(uuid, jsonb) to authenticated;

-- called only by the "orders" edge function (service role) with lines already validated against the published page
create or replace function public.place_order(p_site uuid, p_lines jsonb, p_total numeric, p_currency text, p_name text, p_phone text, p_note text, p_ref text, p_session text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare w record; l jsonb; k text; q integer; s public.site_stock; short boolean := false; v_no integer; v_id uuid;
begin
  select id, owner_id, status into w from public.websites where id = p_site;
  if w.id is null or w.status <> 'published' then raise exception 'site_not_published'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 50 then raise exception 'bad_items'; end if;
  -- lock every tracked item, take what is available, flag the order when something was short (it is never lost)
  for l in select * from jsonb_array_elements(p_lines) loop
    k := lower(btrim(l->>'n')); q := greatest(1, least(99, coalesce((l->>'q')::integer, 1)));
    select * into s from public.site_stock where website_id = p_site and item_key = k for update;
    if found and s.qty is not null then
      if s.qty < q then short := true; end if;
      update public.site_stock set qty = greatest(0, s.qty - q), updated_at = now() where website_id = p_site and item_key = k;
    end if;
  end loop;
  perform pg_advisory_xact_lock(hashtext('site_orders:' || p_site::text));
  select coalesce(max(order_no), 0) + 1 into v_no from public.site_orders where website_id = p_site;
  insert into public.site_orders(website_id, order_no, ref, customer_name, customer_phone, note, items, total, currency, stock_short, session)
  values (p_site, v_no, left(p_ref, 16), left(p_name, 80), left(p_phone, 30), left(p_note, 500), p_lines, p_total, left(p_currency, 8), short, left(p_session, 32))
  returning id into v_id;
  insert into public.notifications(user_id, type, title, body) values (w.owner_id, 'new_order', 'new_order', p_site::text);
  return jsonb_build_object('id', v_id, 'order_no', v_no, 'stock_short', short);
end $$;
revoke all on function public.place_order(uuid, jsonb, numeric, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.place_order(uuid, jsonb, numeric, text, text, text, text, text, text) to service_role;
