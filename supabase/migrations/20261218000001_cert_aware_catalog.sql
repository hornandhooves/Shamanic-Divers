-- =============================================================================
-- SDW-27: certification-aware catalog (ADR 0005)
--
-- The database stays the single source of truth for who may book what. This migration adds:
--   1. catalog_packages() / catalog_sites(): list items with their effective certification requirement and a
--      `locked` flag for a given diver rank. Locked items are visible but never bookable, and sort last.
--   2. can_book_group(): a group is gated by its lowest-certified diver.
--   3. A booking guard: only published packages can be booked (unpublished packages carry no public price and
--      may contain unvalidated sites).
-- All functions run with the caller's privileges (security invoker), so RLS still hides unpublished rows
-- from anonymous visitors.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Group rule: the least-certified diver decides. Fails closed on empty, NULL or out-of-range ranks.
-- -----------------------------------------------------------------------------
create or replace function public.can_book_group(p_package_id uuid, p_cert_ranks smallint[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    coalesce(cardinality(p_cert_ranks), 0) > 0
    and not exists (select 1 from unnest(p_cert_ranks) as r where r is null or r not between 0 and 3)
    and public.can_book(p_package_id, (select min(r) from unnest(p_cert_ranks) as r)::smallint),
    false
  );
$$;

-- -----------------------------------------------------------------------------
-- 2. Booking guard: only published packages can be booked.
-- -----------------------------------------------------------------------------
create or replace function public.enforce_bookable_package()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.packages p where p.id = new.package_id and p.is_published) then
    raise exception 'Package is not published and cannot be booked'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger bookings_published_package_guard
  before insert or update of package_id on public.bookings
  for each row execute function public.enforce_bookable_package();

-- -----------------------------------------------------------------------------
-- 3. Catalog: packages
-- -----------------------------------------------------------------------------
-- p_cert NULL  = no diver context: nothing is locked.
-- p_cert 0..3  = the diver's rank (for a group, pass the lowest rank).
-- Flags: a package is delicate / no_filming / requires_cave_guide if ANY of its sites is.
create or replace function public.catalog_packages(
  p_cert smallint default null,
  p_site_slug text default null,
  p_package_slug text default null
)
returns table (
  id uuid,
  slug text,
  name jsonb,
  description jsonb,
  kind public.package_kind,
  zone public.zone_code,
  tank_count smallint,
  price_cents integer,
  currency char(3),
  min_cert_rank smallint,
  locked boolean,
  is_delicate boolean,
  no_filming boolean,
  requires_cave_guide boolean,
  site_slugs text[],
  sort_order integer
)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_cert is not null and p_cert not between 0 and 3 then
    raise exception 'cert must be between 0 and 3' using errcode = 'invalid_parameter_value';
  end if;

  return query
  select q.*
  from (
    select
      p.id,
      p.slug,
      p.name,
      p.description,
      p.kind,
      p.zone,
      p.tank_count,
      p.price_cents,
      p.currency,
      public.package_min_cert_rank(p.id) as min_cert_rank,
      (p_cert is not null and not public.can_book(p.id, p_cert)) as locked,
      coalesce(bool_or(s.requires_buoyancy_check), false) as is_delicate,
      coalesce(bool_or(not s.filming_allowed), false) as no_filming,
      coalesce(bool_or(s.requires_cave_guide), false) as requires_cave_guide,
      coalesce(array_agg(s.slug order by ps.dive_order, s.slug) filter (where s.id is not null), '{}') as site_slugs,
      p.sort_order
    from public.packages p
    left join public.package_sites ps on ps.package_id = p.id
    left join public.dive_sites s on s.id = ps.site_id
    where (p_package_slug is null or p.slug = p_package_slug)
      and (
        p_site_slug is null
        or exists (
          select 1
          from public.package_sites x
          join public.dive_sites y on y.id = x.site_id
          where x.package_id = p.id and y.slug = p_site_slug
        )
      )
    group by p.id
  ) q
  order by q.locked, q.sort_order, q.slug;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Catalog: dive sites
-- -----------------------------------------------------------------------------
create or replace function public.catalog_sites(
  p_cert smallint default null,
  p_site_slug text default null
)
returns table (
  id uuid,
  slug text,
  name text,
  zone public.zone_code,
  site_type public.dive_site_type,
  min_cert_rank smallint,
  locked boolean,
  max_depth_m numeric,
  summary jsonb,
  description jsonb,
  highlights text[],
  is_delicate boolean,
  buoyancy_notice jsonb,
  no_filming boolean,
  requires_cave_guide boolean,
  sort_order integer
)
language plpgsql
stable
set search_path = ''
as $$
#variable_conflict use_column
begin
  if p_cert is not null and p_cert not between 0 and 3 then
    raise exception 'cert must be between 0 and 3' using errcode = 'invalid_parameter_value';
  end if;

  return query
  select q.*
  from (
    select
      s.id,
      s.slug,
      s.name,
      s.zone,
      s.site_type,
      s.min_cert_rank,
      (p_cert is not null and p_cert < s.min_cert_rank) as locked,
      s.max_depth_m,
      s.summary,
      s.description,
      s.highlights,
      s.requires_buoyancy_check as is_delicate,
      s.buoyancy_notice,
      not s.filming_allowed as no_filming,
      s.requires_cave_guide,
      s.sort_order
    from public.dive_sites s
    where p_site_slug is null or s.slug = p_site_slug
  ) q
  order by q.locked, q.sort_order, q.slug;
end;
$$;

grant execute on function public.can_book_group(uuid, smallint[]) to anon, authenticated;
grant execute on function public.catalog_packages(smallint, text, text) to anon, authenticated;
grant execute on function public.catalog_sites(smallint, text) to anon, authenticated;
