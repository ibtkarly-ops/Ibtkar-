-- Found by the live test (tests/sql/service_suite.sql, B19/D28): the foreign keys "on delete set null" (resource_id, customer_id,
-- converted_order_id) run as an UPDATE, which the row guards refused, so an owner could not delete a staff member / table who had
-- bookings and a customer could not delete their account. The guards now allow a link to be CLEARED, never re-pointed or set.
create or replace function public.sb_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if (new.website_id, new.booking_no, new.service, new.options, new.slot_date, new.start_min, new.dur_min, new.customer_name, new.customer_phone, new.address, new.note, new.price, new.currency, new.created_at, new.party, new.coupon, new.discount)
       is distinct from (old.website_id, old.booking_no, old.service, old.options, old.slot_date, old.start_min, old.dur_min, old.customer_name, old.customer_phone, old.address, old.note, old.price, old.currency, old.created_at, old.party, old.coupon, old.discount)
       or (new.resource_id is distinct from old.resource_id and new.resource_id is not null)
       or (new.customer_id is distinct from old.customer_id and new.customer_id is not null) then
      raise exception 'booking_fields_locked';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.so_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if (new.website_id, new.order_no, new.items, new.total, new.customer_name, new.customer_phone, new.note, new.ref, new.created_at, new.subtotal, new.discount, new.coupon, new.source)
       is distinct from (old.website_id, old.order_no, old.items, old.total, old.customer_name, old.customer_phone, old.note, old.ref, old.created_at, old.subtotal, old.discount, old.coupon, old.source)
       or (new.customer_id is distinct from old.customer_id and new.customer_id is not null) then
      raise exception 'order_fields_locked';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.sq_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and coalesce(current_setting('ibk.system_write', true), '') <> '1' then
    if (new.website_id, new.quote_no, new.service, new.details, new.customer_name, new.customer_phone, new.address, new.session, new.created_at)
       is distinct from (old.website_id, old.quote_no, old.service, old.details, old.customer_name, old.customer_phone, old.address, old.session, old.created_at)
       or (new.customer_id is distinct from old.customer_id and new.customer_id is not null)
       or (new.converted_order_id is distinct from old.converted_order_id and new.converted_order_id is not null) then
      raise exception 'quote_fields_locked';
    end if;
    if new.status = 'accepted' and old.status <> 'accepted' then raise exception 'only_customer_accepts'; end if;
    if new.status = 'converted' and old.status <> 'converted' then raise exception 'convert_with_quote_to_order'; end if;
    if new.status = 'new' and new.price is not null then new.status := 'quoted'; end if;
    if new.status = 'quoted' and new.price is null and coalesce(btrim(new.reply), '') = '' then raise exception 'quote_needs_answer'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
