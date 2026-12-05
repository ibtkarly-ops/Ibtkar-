-- Deleting a site that has a contract failed with a raw "contract_fixed" error: the guard trigger blocked the
-- FK's ON DELETE SET NULL. A contract stays a fixed record; the only allowed change to its link is clearing the site.
create or replace function public.ct_guard_status() returns trigger language plpgsql as $f$
declare ok boolean;
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    ok := case old.status
      when 'awaiting_signature' then new.status in ('viewed','signed','rejected','cancelled','superseded')
      when 'viewed'             then new.status in ('signed','rejected','cancelled','superseded')
      when 'signed'             then new.status in ('approved','rejected','cancelled')
      when 'approved'           then new.status in ('cancelled')
      else false end;
    if not ok then raise exception 'invalid_transition % -> %', old.status, new.status; end if;
    if new.status = 'signed' and not exists (select 1 from public.contract_signatures s where s.contract_id = new.id) then raise exception 'signature_required'; end if;
    if new.status = 'approved' and (new.final_pdf_path is null or new.final_sha256 is null) then raise exception 'final_copy_required'; end if;
  end if;
  if tg_op = 'UPDATE' and (
       (new.customer_id, new.template_version_id, new.contract_number) is distinct from (old.customer_id, old.template_version_id, old.contract_number)
    or (new.website_id is distinct from old.website_id and new.website_id is not null)
  ) then raise exception 'contract_fixed'; end if;
  new.updated_at := now();
  return new;
end $f$;
