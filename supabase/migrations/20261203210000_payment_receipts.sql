-- Bank-transfer receipts: columns, private bucket, policies (RPC sub_order_receipt applied live; see project)
alter table public.subscription_orders add column if not exists receipt_path text, add column if not exists receipt_at timestamptz, add column if not exists pay_ref text;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('payment-receipts','payment-receipts',false,5242880,array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
create policy pr_ins on storage.objects for insert to authenticated with check (bucket_id='payment-receipts' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy pr_sel on storage.objects for select to authenticated using (bucket_id='payment-receipts' and ((storage.foldername(name))[1]=(select auth.uid())::text or public.is_admin()));
