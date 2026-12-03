-- PostgreSQL regular expressions allow at most 255 repetitions ("{4,300}" raises "invalid repetition count(s)"),
-- so every non-empty pay_link failed to save. Same rule (https, no spaces/angle brackets/quotes, 4-300 chars) without the oversized repeat.
alter table public.site_features drop constraint if exists site_features_pay_link_check;
alter table public.site_features add constraint site_features_pay_link_check
  check (pay_link is null or (pay_link ~ '^https://[^[:space:]<>"'']+$' and length(pay_link) between 12 and 308));
