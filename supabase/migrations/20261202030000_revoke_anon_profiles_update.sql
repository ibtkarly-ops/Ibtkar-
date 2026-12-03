-- Applied 2026-12-02: anon never needs to update profiles (RLS already blocked
-- it because every profiles policy is `to authenticated`); drop the stray grant.
revoke update on public.profiles from anon;
