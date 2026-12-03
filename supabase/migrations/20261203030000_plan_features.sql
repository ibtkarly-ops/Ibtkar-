-- Plans get an owner-editable description, a feature list (per language) and a "most popular" flag.
alter table public.plans
  add column if not exists description_ar text check (description_ar is null or length(description_ar) <= 300),
  add column if not exists description_en text check (description_en is null or length(description_en) <= 300),
  add column if not exists features_ar text[] not null default '{}' check (cardinality(features_ar) <= 20),
  add column if not exists features_en text[] not null default '{}' check (cardinality(features_en) <= 20),
  add column if not exists popular boolean not null default false;
update public.plans set popular = true where code = 'web' and not exists (select 1 from public.plans where popular);   -- keeps today's highlighted plan
