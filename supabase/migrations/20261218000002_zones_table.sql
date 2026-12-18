-- =============================================================================
-- SDW-29: zones as data (ADR 0006)
--
-- Replaces the zone_code enum with a zones table so a new diving area is rows, not a migration or a deploy:
--   1. zones: localized name, publish switch, timezone and pickup defaults per area.
--   2. dive_sites / packages / fees reference zones.code (foreign key); packages may override the pickup time.
--   3. guide_zones replaces guides.zones[] (an array cannot carry a foreign key).
--   4. An item is public only if its zone AND the item itself are published (RLS and catalog functions).
--   5. catalog_zones(), and a zone filter on catalog_packages() / catalog_sites().
-- Existing codes (tulum, riviera_maya, cozumel) are kept, so API values and seed data do not change.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. zones
-- -----------------------------------------------------------------------------
create table public.zones (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  name jsonb not null check (public.is_localized(name)),
  is_published boolean not null default false,
  timezone text not null default 'America/Cancun',
  -- Standard pickup for tours in this zone. NULL = not defined yet (a package may set its own).
  default_pickup_time time,
  pickup_notes jsonb check (pickup_notes is null or public.is_localized(pickup_notes)),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.zones is
  'Diving areas. Public only when is_published. Add an area by inserting a row and publishing it (ADR 0006).';

create trigger zones_set_updated_at
  before update on public.zones
  for each row execute function public.set_updated_at();

alter table public.zones enable row level security;
create policy zones_read on public.zones for select using (is_published or public.is_admin());
create policy zones_admin_insert on public.zones for insert to authenticated
  with check ((select public.is_admin()));
create policy zones_admin_update on public.zones for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy zones_admin_delete on public.zones for delete to authenticated
  using ((select public.is_admin()));
-- New tables inherit broad default privileges on Supabase: state exactly what each role may do.
revoke all on public.zones from anon, authenticated;
grant select on public.zones to anon, authenticated;
grant insert, update, delete on public.zones to authenticated;   -- admin-only via RLS

-- Launch state: only Tulum is public (brochure scope). 08:30 is the brochure's standard pickup.
insert into public.zones (code, name, is_published, default_pickup_time, sort_order) values
  ('tulum',        '{"en": "Tulum", "es": "Tulum"}',               true,  '08:30', 10),
  ('riviera_maya', '{"en": "Riviera Maya", "es": "Riviera Maya"}', false, null,    20),
  ('cozumel',      '{"en": "Cozumel", "es": "Cozumel"}',           false, null,    30);

-- -----------------------------------------------------------------------------
-- 2. Objects that depend on the enum are dropped first and recreated below.
-- -----------------------------------------------------------------------------
drop function public.catalog_packages(smallint, text, text);
drop function public.catalog_sites(smallint, text);
drop view public.guide_public_profiles;

-- -----------------------------------------------------------------------------
-- 3. enum columns -> foreign keys to zones
-- -----------------------------------------------------------------------------
alter table public.dive_sites alter column zone type text using zone::text;
alter table public.packages   alter column zone type text using zone::text;
alter table public.fees       alter column zone type text using zone::text;

alter table public.dive_sites add constraint dive_sites_zone_fkey foreign key (zone) references public.zones (code);
alter table public.packages   add constraint packages_zone_fkey   foreign key (zone) references public.zones (code);
alter table public.fees       add constraint fees_zone_fkey       foreign key (zone) references public.zones (code);

-- Covering indexes for the new foreign keys (dive_sites_zone_idx already exists).
create index packages_zone_idx on public.packages (zone);
create index fees_zone_idx on public.fees (zone) where zone is not null;

-- Optional per-package pickup override; the resolved pickup is coalesce(package, zone).
alter table public.packages add column pickup_time time;
comment on column public.packages.pickup_time is
  'Overrides zones.default_pickup_time for this package. NULL = use the zone default.';

-- -----------------------------------------------------------------------------
-- 4. guides.zones[] -> guide_zones
-- -----------------------------------------------------------------------------
create table public.guide_zones (
  guide_id uuid not null references public.guides (id) on delete cascade,
  zone_code text not null references public.zones (code),
  primary key (guide_id, zone_code)
);
create index guide_zones_zone_idx on public.guide_zones (zone_code);

insert into public.guide_zones (guide_id, zone_code)
  select g.id, z::text from public.guides g, unnest(g.zones) as z
  on conflict do nothing;

alter table public.guides drop column zones;

alter table public.guide_zones enable row level security;
create policy guide_zones_read on public.guide_zones for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.guides g
      where g.id = guide_id and g.profile_id = (select auth.uid())
    )
  );
create policy guide_zones_admin_insert on public.guide_zones for insert to authenticated
  with check ((select public.is_admin()));
create policy guide_zones_admin_update on public.guide_zones for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy guide_zones_admin_delete on public.guide_zones for delete to authenticated
  using ((select public.is_admin()));
revoke all on public.guide_zones from anon, authenticated;
grant select, insert, update, delete on public.guide_zones to authenticated;   -- writes admin-only via RLS

-- An active guide must have at least one zone. Checked at commit (deferred) so a guide and its zones can be
-- written in either order inside one transaction, which the data loader relies on.
create or replace function public.enforce_guide_has_zone()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_guide uuid;
begin
  if tg_table_name = 'guides' then
    v_guide := new.id;
  else
    v_guide := old.guide_id;
  end if;
  if exists (select 1 from public.guides g where g.id = v_guide and g.is_active)
     and not exists (select 1 from public.guide_zones gz where gz.guide_id = v_guide) then
    raise exception 'Active guide % must have at least one zone', v_guide
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create constraint trigger guides_require_zone
  after insert or update of is_active on public.guides
  deferrable initially deferred
  for each row execute function public.enforce_guide_has_zone();

create constraint trigger guide_zones_require_zone
  after delete or update on public.guide_zones
  deferrable initially deferred
  for each row execute function public.enforce_guide_has_zone();

-- Public-safe projection. `zones` keeps its shape (array of codes) but lists only published zones, so an
-- unpublished area is not revealed through a guide.
create view public.guide_public_profiles as
  select
    g.id, g.slug, g.display_name, g.title, g.bio, g.photo_path, g.languages,
    array(
      select gz.zone_code
      from public.guide_zones gz
      join public.zones z on z.code = gz.zone_code and z.is_published
      where gz.guide_id = g.id
      order by z.sort_order, z.code
    ) as zones,
    g.is_cave_certified, g.max_cert_rank
  from public.guides g
  where g.is_active and not g.is_placeholder;
grant select on public.guide_public_profiles to anon, authenticated;

-- Hard assignment rule: the guide must work in the package's zone.
create or replace function public.guide_meets_hard_rules(p_guide_id uuid, p_booking_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.guides g
    join public.bookings b on b.id = p_booking_id
    join public.packages p on p.id = b.package_id
    where g.id = p_guide_id
      and g.is_active
      and exists (select 1 from public.guide_zones gz where gz.guide_id = g.id and gz.zone_code = p.zone)
      and g.max_cert_rank >= public.package_min_cert_rank(p.id)
      and (not public.package_requires_cave_guide(p.id) or g.is_cave_certified)
      and b.briefing_language = any (g.languages)
  );
$$;

-- -----------------------------------------------------------------------------
-- 5. Public only if the zone AND the item are published
-- -----------------------------------------------------------------------------
drop policy dive_sites_read on public.dive_sites;
create policy dive_sites_read on public.dive_sites for select
  using (
    public.is_admin()
    or (is_published and exists (select 1 from public.zones z where z.code = zone and z.is_published))
  );

drop policy packages_read on public.packages;
create policy packages_read on public.packages for select
  using (
    public.is_admin()
    or (is_published and exists (select 1 from public.zones z where z.code = zone and z.is_published))
  );

drop policy fees_read on public.fees;
create policy fees_read on public.fees for select
  using (
    public.is_admin()
    or (
      is_published
      and (zone is null or exists (select 1 from public.zones z where z.code = zone and z.is_published))
    )
  );

-- Only packages in a published zone can be booked (new bookings or a package change).
create or replace function public.enforce_bookable_package()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.packages p
    join public.zones z on z.code = p.zone
    where p.id = new.package_id and p.is_published and z.is_published
  ) then
    raise exception 'Package is not published and cannot be booked'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Catalog functions (security invoker: RLS still decides which rows are visible)
-- -----------------------------------------------------------------------------
-- An unknown zone, and a zone the caller cannot see, raise the same error (hint INVALID_ZONE), so an
-- unpublished area is not revealed.
create or replace function public.catalog_zones()
returns table (
  code text,
  name jsonb,
  default_pickup_time time,
  pickup_notes jsonb,
  sort_order integer,
  site_count bigint,
  package_count bigint
)
language sql
stable
set search_path = ''
as $$
  select
    z.code, z.name, z.default_pickup_time, z.pickup_notes, z.sort_order,
    (select count(*) from public.dive_sites s where s.zone = z.code),
    (select count(*) from public.packages p where p.zone = z.code)
  from public.zones z
  order by z.sort_order, z.code;
$$;

create or replace function public.catalog_packages(
  p_cert smallint default null,
  p_site_slug text default null,
  p_package_slug text default null,
  p_zone text default null
)
returns table (
  id uuid,
  slug text,
  name jsonb,
  description jsonb,
  kind public.package_kind,
  zone text,
  pickup_time time,
  pickup_notes jsonb,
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
  if p_zone is not null and not exists (select 1 from public.zones z where z.code = p_zone) then
    raise exception 'unknown zone' using errcode = 'invalid_parameter_value', hint = 'INVALID_ZONE';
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
      coalesce(p.pickup_time, z.default_pickup_time) as pickup_time,
      z.pickup_notes,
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
    join public.zones z on z.code = p.zone
    left join public.package_sites ps on ps.package_id = p.id
    left join public.dive_sites s on s.id = ps.site_id
    where (p_package_slug is null or p.slug = p_package_slug)
      and (p_zone is null or p.zone = p_zone)
      and (
        p_site_slug is null
        or exists (
          select 1
          from public.package_sites x
          join public.dive_sites y on y.id = x.site_id
          where x.package_id = p.id and y.slug = p_site_slug
        )
      )
    group by p.id, z.code
  ) q
  order by q.locked, q.sort_order, q.slug;
end;
$$;

create or replace function public.catalog_sites(
  p_cert smallint default null,
  p_site_slug text default null,
  p_zone text default null
)
returns table (
  id uuid,
  slug text,
  name text,
  zone text,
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
  if p_zone is not null and not exists (select 1 from public.zones z where z.code = p_zone) then
    raise exception 'unknown zone' using errcode = 'invalid_parameter_value', hint = 'INVALID_ZONE';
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
    join public.zones z on z.code = s.zone
    where (p_site_slug is null or s.slug = p_site_slug)
      and (p_zone is null or s.zone = p_zone)
  ) q
  order by q.locked, q.sort_order, q.slug;
end;
$$;

grant execute on function public.catalog_zones() to anon, authenticated;
grant execute on function public.catalog_packages(smallint, text, text, text) to anon, authenticated;
grant execute on function public.catalog_sites(smallint, text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. The enum is no longer used
-- -----------------------------------------------------------------------------
drop type public.zone_code;
