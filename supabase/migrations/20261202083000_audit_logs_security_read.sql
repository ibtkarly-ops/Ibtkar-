-- The Auditor and Security Admin must be able to read the platform audit log (read-only; the existing insert policy is unchanged).
create policy a_sec_sel on public.audit_logs for select to authenticated using (public.sec_read());
