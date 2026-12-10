-- Reserved sub-domain names: one list, used everywhere.
--
-- Customer sites are served from <name>.ibtkar.ly and the whole *.ibtkar.ly
-- zone goes through the sites-proxy Worker, so a name a customer registers is
-- a name the platform can no longer use for itself.
--
-- Problems this fixes (all found by reading the live functions):
--   1. Two different lists decided what a customer may register:
--        slug_ok()          -> its own inline list     (used by the setup wizard
--                                                        via slug_available(), and
--                                                        by the guard_slug trigger)
--        reserved_slugs()   -> a different list        (used by the
--                                                        validate_website_slug trigger
--                                                        and subdomain_available())
--      So for register / billing / pay / email the wizard said "available" and
--      the save then failed with reserved_subdomain, and for auth it was the
--      other way round.
--   2. Nothing reserved the platform's own products: any customer could have
--      registered khatm.ibtkar.ly, the address of the Khatmat service.
--
-- What it does:
--   * reserved_slugs() becomes the only list: every name from both old lists
--     plus khatm and khatmat.
--   * slug_ok() reads that list instead of carrying a copy of its own.
--   * Stops (and changes nothing) if a site already holds a reserved name,
--     because both slug triggers would then reject every later update of
--     that site, publishing included.
--
-- Nothing else changes: the name format rules are the same, no table is
-- altered, grants are kept (CREATE OR REPLACE), and running it twice is safe.
-- To reserve another name later, add it to reserved_slugs() only.

begin;

create or replace function public.reserved_slugs()
returns text[]
language sql
immutable
set search_path to 'public'
as $$
  select array[
    'www','app','api','admin','mail','smtp','ftp','dashboard','status','support','help',
    'blog','cdn','static','assets','login','register','ibtikar','ibtkar','sites','dev',
    'test','staging','billing','pay','docs','ns1','ns2','root','email','webmail',
    'auth',
    'khatm','khatmat'
  ];
$$;

create or replace function public.slug_ok(p text)
returns boolean
language sql
immutable
set search_path to 'public'
as $$
  select p ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' and p !~ '--'
     and p <> all (public.reserved_slugs());
$$;

do $$
declare clash text;
begin
  select string_agg(slug, ', ') into clash
    from public.websites
   where slug = any (public.reserved_slugs());
  if clash is not null then
    raise exception 'reserved_subdomains: these sites already use a reserved name and would be blocked from updating: %', clash;
  end if;
end $$;

commit;
