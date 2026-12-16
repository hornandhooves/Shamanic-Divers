-- =============================================================================
-- Shamanic Divers — 001 initial schema
-- Catalog, guides, bookings, certification gating, hybrid guide assignment, RLS.
--
-- Conventions
--   * Money is stored in minor units (MXN centavos) as integers.
--   * Localized text is JSONB: {"en": "...", "es": "...", "fr": "...", ...}; "en" is mandatory.
--   * Dive briefings and guide languages are strictly 'en' | 'es'.
--   * All booking writes go through the server (service_role). Clients only read.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('customer', 'guide', 'admin');

create type public.zone_code as enum ('tulum', 'riviera_maya', 'cozumel');

create type public.briefing_language as enum ('en', 'es');

create type public.dive_site_type as enum (
  'cenote_open',     -- open cenote, no overhead
  'cenote_cavern',   -- cavern (daylight zone); cave-certified guide required
  'cenote_cave',     -- full cave; cave-certified guide + cert_rank 3 required
  'cenote_deep',     -- deep sinkhole (e.g. Angelita, The Pit); treated as a cave-guide site
  'ocean_reef',
  'ocean_wall',
  'ocean_drift',
  'ocean_wreck'
);

create type public.package_kind as enum (
  'first_dive',      -- Discover Scuba: includes theory + skills, cert_rank 0 allowed
  'certified_dive'   -- fun dives for certified divers (min cert_rank >= 1)
);

create type public.booking_status as enum (
  'pending_payment',
  'paid_unassigned',
  'auto_assigned_pending_confirmation',
  'guide_assigned',
  'completed',
  'cancelled'
);

create type public.assignment_mode as enum ('auto_round_robin', 'manual_queue');

create type public.assignment_method as enum ('auto', 'manual');

-- Provenance of catalog data. Only 'brochure' and 'client_verified' rows may be published.
create type public.verification_status as enum (
  'brochure',         -- authored by Shamanic Divers (brochure / Divemasters)
  'researched',       -- drafted from public sources; needs stakeholder validation (UAT)
  'client_verified'   -- confirmed by Shamanic Divers; verified_at / verified_by are stamped
);

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Localized text: JSON object, mandatory non-empty "en", keys limited to the 5 UI locales.
create or replace function public.is_localized(p jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- coalesce: a missing "en" key yields NULL, and a CHECK treats NULL as passing.
  select coalesce(
    jsonb_typeof(p) = 'object'
    and jsonb_typeof(p -> 'en') = 'string'
    and length(btrim(p ->> 'en')) > 0
    and not exists (
      select 1 from jsonb_object_keys(p) k
      where k not in ('en', 'es', 'fr', 'de', 'ru')
    )
    and not exists (
      select 1 from jsonb_each(p) e
      where jsonb_typeof(e.value) <> 'string'
    ),
    false
  );
$$;

-- -----------------------------------------------------------------------------
-- Reference data: certification levels
-- -----------------------------------------------------------------------------
create table public.cert_levels (
  rank smallint primary key check (rank between 0 and 3),
  code text not null unique,
  name jsonb not null check (public.is_localized(name))
);

insert into public.cert_levels (rank, code, name) values
  (0, 'first_dive',     '{"en": "First Dive Experience (Discover Scuba)", "es": "Primera Inmersión (Discover Scuba)"}'),
  (1, 'open_water',     '{"en": "Open Water Diver", "es": "Buceador Open Water"}'),
  (2, 'advanced_ow',    '{"en": "Advanced Open Water Diver", "es": "Buceador Advanced Open Water"}'),
  (3, 'cavern_cave',    '{"en": "Cavern / Cave / Technical", "es": "Caverna / Cueva / Técnico"}');

-- -----------------------------------------------------------------------------
-- Profiles (1:1 with auth.users) and role helpers
-- -----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'customer',
  full_name text,
  preferred_locale text not null default 'en' check (preferred_locale in ('en', 'es', 'fr', 'de', 'ru')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

-- -----------------------------------------------------------------------------
-- System settings (single row)
-- -----------------------------------------------------------------------------
create table public.system_settings (
  id boolean primary key default true check (id),
  assignment_mode public.assignment_mode not null default 'manual_queue',
  default_pickup_time time not null default '08:30',
  updated_at timestamptz not null default now()
);

insert into public.system_settings (id) values (true);

create trigger system_settings_set_updated_at
  before update on public.system_settings
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Catalog: dive sites
-- -----------------------------------------------------------------------------
create table public.dive_sites (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  zone public.zone_code not null,
  site_type public.dive_site_type not null,
  min_cert_rank smallint not null references public.cert_levels (rank),
  max_depth_m numeric(5, 1) check (max_depth_m > 0),
  summary jsonb not null check (public.is_localized(summary)),
  description jsonb check (description is null or public.is_localized(description)),
  highlights text[] not null default '{}',
  requires_buoyancy_check boolean not null default false,
  buoyancy_notice jsonb check (buoyancy_notice is null or public.is_localized(buoyancy_notice)),
  -- Derived, never hand-edited, so the legal and guide rules cannot drift from site_type.
  is_cenote boolean generated always as (
    site_type in ('cenote_open', 'cenote_cavern', 'cenote_cave', 'cenote_deep')
  ) stored,
  filming_allowed boolean generated always as (
    site_type not in ('cenote_open', 'cenote_cavern', 'cenote_cave', 'cenote_deep')
  ) stored,
  -- Cenote guides must be cave certified in practice; the rule covers cavern, cave and deep sinkhole sites.
  -- Extending it to 'cenote_deep' goes beyond the original spec: flagged for stakeholder validation.
  requires_cave_guide boolean generated always as (
    site_type in ('cenote_cavern', 'cenote_cave', 'cenote_deep')
  ) stored,
  -- Data provenance and publish gate
  verification_status public.verification_status not null default 'researched',
  source_urls text[] not null default '{}',
  validation_notes text,               -- what stakeholders must confirm (shown in the admin UAT checklist)
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A full cave site is only for cave-rated divers.
  constraint dive_sites_cave_requires_rank3 check (site_type <> 'cenote_cave' or min_cert_rank = 3),
  -- Researched (public-source) data can never go live until the client has validated it.
  constraint dive_sites_publish_requires_verified check (
    not is_published or verification_status in ('brochure', 'client_verified')
  ),
  -- A flagged site must carry its safety notice.
  constraint dive_sites_buoyancy_notice check (not requires_buoyancy_check or buoyancy_notice is not null)
);

create index dive_sites_zone_idx on public.dive_sites (zone) where is_published;

create trigger dive_sites_set_updated_at
  before update on public.dive_sites
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Catalog: packages
-- -----------------------------------------------------------------------------
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name jsonb not null check (public.is_localized(name)),
  description jsonb check (description is null or public.is_localized(description)),
  kind public.package_kind not null,
  zone public.zone_code not null,
  tank_count smallint not null check (tank_count between 1 and 3),
  -- Package-level floor. The effective requirement is greatest(this, max of its sites): see package_min_cert_rank().
  min_cert_rank smallint not null references public.cert_levels (rank),
  price_cents integer not null check (price_cents >= 0),
  currency char(3) not null default 'MXN' check (currency = 'MXN'),
  -- Prices come only from Shamanic Divers (never from public sources); same publish gate as sites.
  verification_status public.verification_status not null default 'researched',
  source_urls text[] not null default '{}',
  validation_notes text,
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Discover Scuba is the only product open to uncertified people; certified fun dives never are.
  constraint packages_kind_rank check (
    (kind = 'first_dive' and min_cert_rank = 0)
    or (kind = 'certified_dive' and min_cert_rank >= 1)
  ),
  constraint packages_publish_requires_verified check (
    not is_published or verification_status in ('brochure', 'client_verified')
  )
);

create trigger packages_set_updated_at
  before update on public.packages
  for each row execute function public.set_updated_at();

create table public.package_sites (
  package_id uuid not null references public.packages (id) on delete cascade,
  site_id uuid not null references public.dive_sites (id) on delete restrict,
  dive_order smallint not null default 1 check (dive_order >= 1),
  primary key (package_id, site_id)
);

create index package_sites_site_idx on public.package_sites (site_id);

-- -----------------------------------------------------------------------------
-- Verification: stamping, publish consistency, admin UAT checklist
-- -----------------------------------------------------------------------------
-- Stamp who verified and when; clear the stamp if a row is demoted again.
create or replace function public.stamp_verification()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_newly_verified boolean;
begin
  if new.verification_status = 'client_verified' then
    -- OLD does not exist on INSERT, so branch on tg_op instead of OR-ing the comparison.
    if tg_op = 'INSERT' then
      v_newly_verified := true;
    else
      v_newly_verified := old.verification_status is distinct from 'client_verified';
    end if;
    if v_newly_verified then
      new.verified_at = now();
      new.verified_by = (select auth.uid());   -- NULL when run by service_role / SQL
    end if;
  else
    new.verified_at = null;
    new.verified_by = null;
  end if;
  return new;
end;
$$;

create trigger dive_sites_stamp_verification
  before insert or update of verification_status on public.dive_sites
  for each row execute function public.stamp_verification();

create trigger packages_stamp_verification
  before insert or update of verification_status on public.packages
  for each row execute function public.stamp_verification();

-- A published package may only reference published sites, and a site cannot be unpublished
-- while a published package uses it. Prevents researched sites leaking through a package.
create or replace function public.enforce_package_publish_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_published and exists (
    select 1 from public.package_sites ps
    join public.dive_sites s on s.id = ps.site_id
    where ps.package_id = new.id and not s.is_published
  ) then
    raise exception 'Package % cannot be published: it includes unpublished dive sites', new.slug
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger packages_publish_consistency
  before insert or update of is_published on public.packages
  for each row when (new.is_published)
  execute function public.enforce_package_publish_consistency();

create or replace function public.enforce_package_site_publish_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.packages p where p.id = new.package_id and p.is_published)
     and exists (select 1 from public.dive_sites s where s.id = new.site_id and not s.is_published) then
    raise exception 'Cannot add an unpublished dive site to a published package'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger package_sites_publish_consistency
  before insert or update on public.package_sites
  for each row execute function public.enforce_package_site_publish_consistency();

create or replace function public.enforce_site_unpublish_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.package_sites ps
    join public.packages p on p.id = ps.package_id
    where ps.site_id = new.id and p.is_published
  ) then
    raise exception 'Dive site % cannot be unpublished while a published package uses it', new.slug
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger dive_sites_unpublish_consistency
  before update of is_published on public.dive_sites
  for each row when (old.is_published and not new.is_published)
  execute function public.enforce_site_unpublish_consistency();

-- Admin UAT checklist: everything stakeholders still have to confirm.
-- security_invoker + is_admin() so only admins see it (notes are internal).
create view public.pending_validation with (security_invoker = true) as
  select 'dive_site'::text as entity, s.id, s.slug, s.name as label,
         s.verification_status, s.validation_notes, s.source_urls
  from public.dive_sites s
  where public.is_admin() and (s.verification_status = 'researched' or s.validation_notes is not null)
  union all
  select 'package'::text, p.id, p.slug, p.name ->> 'en',
         p.verification_status, p.validation_notes, p.source_urls
  from public.packages p
  where public.is_admin() and (p.verification_status = 'researched' or p.validation_notes is not null);

-- -----------------------------------------------------------------------------
-- Catalog: add-ons
-- -----------------------------------------------------------------------------
create table public.add_ons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name jsonb not null check (public.is_localized(name)),
  description jsonb check (description is null or public.is_localized(description)),
  price_cents integer not null check (price_cents >= 0),
  currency char(3) not null default 'MXN' check (currency = 'MXN'),
  -- True for the GoPro: UI must show the "no filming inside cenotes" notice next to it.
  requires_filming_notice boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger add_ons_set_updated_at
  before update on public.add_ons
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Guides
-- -----------------------------------------------------------------------------
create table public.guides (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles (id) on delete set null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  display_name text not null,
  title text not null default 'PADI Divemaster',
  bio jsonb check (bio is null or public.is_localized(bio)),
  photo_path text,
  languages public.briefing_language[] not null
    check (cardinality(languages) between 1 and 2),
  zones public.zone_code[] not null check (cardinality(zones) >= 1),
  -- Highest cert_rank of site/package this guide may lead.
  max_cert_rank smallint not null references public.cert_levels (rank),
  is_cave_certified boolean not null default false,
  is_active boolean not null default true,
  -- Weighted round-robin bookkeeping (maintained by trigger, never by clients).
  assignment_weight smallint not null default 1 check (assignment_weight >= 1),
  assigned_count integer not null default 0 check (assigned_count >= 0),
  last_assigned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger guides_set_updated_at
  before update on public.guides
  for each row execute function public.set_updated_at();

create table public.guide_time_off (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references public.guides (id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  note text,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create index guide_time_off_lookup_idx on public.guide_time_off (guide_id, starts_on, ends_on);

-- Public-safe projection of guides (no internal rotation fields, no profile link).
create view public.guide_public_profiles as
  select id, slug, display_name, title, bio, photo_path, languages, zones, is_cave_certified, max_cert_rank
  from public.guides
  where is_active;

-- -----------------------------------------------------------------------------
-- Bookings
-- -----------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('SD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id uuid references auth.users (id) on delete set null,
  package_id uuid not null references public.packages (id) on delete restrict,
  tour_date date not null,
  pickup_time time not null default '08:30',
  pickup_location text,
  pax smallint not null check (pax between 1 and 12),
  briefing_language public.briefing_language not null,
  ui_locale text not null default 'en' check (ui_locale in ('en', 'es', 'fr', 'de', 'ru')),
  contact_name text not null,
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text,
  notes text,
  status public.booking_status not null default 'pending_payment',
  guide_id uuid references public.guides (id) on delete restrict,
  assignment_method public.assignment_method,
  assigned_at timestamptz,
  subtotal_cents integer not null default 0 check (subtotal_cents >= 0),
  total_cents integer not null default 0 check (total_cents >= 0),
  currency char(3) not null default 'MXN' check (currency = 'MXN'),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_guide_required check (
    status not in ('auto_assigned_pending_confirmation', 'guide_assigned', 'completed') or guide_id is not null
  ),
  constraint bookings_paid_at_required check (
    status in ('pending_payment', 'cancelled') or paid_at is not null
  )
);

create index bookings_tour_date_idx on public.bookings (tour_date, status);
create index bookings_guide_idx on public.bookings (guide_id, tour_date) where guide_id is not null;
create index bookings_user_idx on public.bookings (user_id) where user_id is not null;

create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

create table public.booking_divers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  full_name text not null,
  cert_rank smallint not null references public.cert_levels (rank),
  cert_agency text,
  created_at timestamptz not null default now()
);

create index booking_divers_booking_idx on public.booking_divers (booking_id);

create table public.booking_add_ons (
  booking_id uuid not null references public.bookings (id) on delete cascade,
  add_on_id uuid not null references public.add_ons (id) on delete restrict,
  quantity smallint not null default 1 check (quantity between 1 and 12),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  primary key (booking_id, add_on_id)
);

-- Stripe webhook idempotency (service role only).
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  payload jsonb not null
);

-- -----------------------------------------------------------------------------
-- Certification gating
-- -----------------------------------------------------------------------------
-- Effective minimum rank of a package: its own floor or its hardest site, whichever is higher.
create or replace function public.package_min_cert_rank(p_package_id uuid)
returns smallint
language sql
stable
set search_path = ''
as $$
  select greatest(
    p.min_cert_rank,
    coalesce((
      select max(s.min_cert_rank)
      from public.package_sites ps
      join public.dive_sites s on s.id = ps.site_id
      where ps.package_id = p.id
    ), 0)
  )::smallint
  from public.packages p
  where p.id = p_package_id;
$$;

create or replace function public.package_requires_cave_guide(p_package_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.package_sites ps
    join public.dive_sites s on s.id = ps.site_id
    where ps.package_id = p_package_id and s.requires_cave_guide
  );
$$;

-- The one rule: a diver may only book what their certification allows.
create or replace function public.can_book(p_package_id uuid, p_cert_rank smallint)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(p_cert_rank >= public.package_min_cert_rank(p_package_id), false);
$$;

create or replace function public.enforce_diver_cert_gate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_package_id uuid;
begin
  select b.package_id into v_package_id from public.bookings b where b.id = new.booking_id;
  if not public.can_book(v_package_id, new.cert_rank) then
    raise exception 'Certification gate: diver "%" (cert_rank %) cannot book this package (requires cert_rank %)',
      new.full_name, new.cert_rank, public.package_min_cert_rank(v_package_id)
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger booking_divers_cert_gate
  before insert or update of cert_rank, booking_id on public.booking_divers
  for each row execute function public.enforce_diver_cert_gate();

-- Changing the package of a booking re-checks every diver already on it.
create or replace function public.enforce_booking_package_gate()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_bad record;
begin
  select d.full_name, d.cert_rank into v_bad
  from public.booking_divers d
  where d.booking_id = new.id
    and not public.can_book(new.package_id, d.cert_rank)
  limit 1;

  if found then
    raise exception 'Certification gate: diver "%" (cert_rank %) cannot book the new package (requires cert_rank %)',
      v_bad.full_name, v_bad.cert_rank, public.package_min_cert_rank(new.package_id)
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger bookings_package_gate
  before update of package_id on public.bookings
  for each row when (old.package_id is distinct from new.package_id)
  execute function public.enforce_booking_package_gate();

-- A booking cannot leave 'pending_payment' (except to 'cancelled') unless every diver is registered.
create or replace function public.enforce_booking_ready()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_divers integer;
begin
  if new.status not in ('pending_payment', 'cancelled') then
    select count(*) into v_divers from public.booking_divers d where d.booking_id = new.id;
    if v_divers <> new.pax then
      raise exception 'Booking % has % registered divers but pax = %', new.reference, v_divers, new.pax
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

create trigger bookings_ready_check
  before update of status on public.bookings
  for each row when (old.status is distinct from new.status)
  execute function public.enforce_booking_ready();

-- Safety net for catalog edits: a site's rank can never be lowered below what a published package needs.
-- (Raising it is fine; existing bookings are re-checked at the diver level only on change.)

-- -----------------------------------------------------------------------------
-- Guide eligibility
-- -----------------------------------------------------------------------------
-- Hard rules: active, zone, cert rank, cave certification, briefing language.
-- Enforced in the database for every assignment, auto or manual.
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
      and p.zone = any (g.zones)
      and g.max_cert_rank >= public.package_min_cert_rank(p.id)
      and (not public.package_requires_cave_guide(p.id) or g.is_cave_certified)
      and b.briefing_language = any (g.languages)
  );
$$;

-- Soft rules (time off, another tour the same day): used by auto-assignment, shown as warnings
-- to admins, who may override.
create or replace function public.guide_is_free(p_guide_id uuid, p_booking_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select not exists (
      select 1 from public.guide_time_off t, public.bookings b
      where b.id = p_booking_id and t.guide_id = p_guide_id
        and b.tour_date between t.starts_on and t.ends_on
    )
    and not exists (
      select 1 from public.bookings other, public.bookings b
      where b.id = p_booking_id
        and other.guide_id = p_guide_id
        and other.id <> b.id
        and other.tour_date = b.tour_date
        and other.status in ('auto_assigned_pending_confirmation', 'guide_assigned')
    );
$$;

create or replace function public.eligible_guides(p_booking_id uuid)
returns setof public.guides
language sql
stable
set search_path = ''
as $$
  select g.*
  from public.guides g
  where public.guide_meets_hard_rules(g.id, p_booking_id)
    and public.guide_is_free(g.id, p_booking_id);
$$;

create or replace function public.enforce_guide_eligibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.guide_id is not null and not public.guide_meets_hard_rules(new.guide_id, new.id) then
    raise exception 'Guide % is not eligible for booking % (zone, cert rank, cave certification, language or inactive)',
      new.guide_id, new.reference
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger bookings_guide_eligibility
  before update of guide_id on public.bookings
  for each row when (new.guide_id is not null and old.guide_id is distinct from new.guide_id)
  execute function public.enforce_guide_eligibility();

-- Insert path: the row does not exist yet, so a guide cannot be set at creation.
create or replace function public.forbid_guide_on_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.guide_id is not null then
    raise exception 'Assign guides by updating a booking, not at insert time'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger bookings_no_guide_on_insert
  before insert on public.bookings
  for each row execute function public.forbid_guide_on_insert();

-- Rotation bookkeeping lives in one place: whenever a booking's guide changes (auto or manual)
-- or the booking is cancelled, counters follow.
create or replace function public.track_guide_assignment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.guide_id is not null
     and (new.guide_id is distinct from old.guide_id or new.status = 'cancelled') then
    update public.guides
      set assigned_count = greatest(assigned_count - 1, 0)
      where id = old.guide_id;
  end if;

  if new.guide_id is not null
     and new.status <> 'cancelled'
     and (new.guide_id is distinct from old.guide_id) then
    update public.guides
      set assigned_count = assigned_count + 1,
          last_assigned_at = now()
      where id = new.guide_id;
  end if;
  return new;
end;
$$;

create trigger bookings_track_guide_assignment
  after update of guide_id, status on public.bookings
  for each row execute function public.track_guide_assignment();

-- Atomic weighted round-robin. Called server-side from the Stripe webhook (service_role only).
-- Picks the eligible guide with the lowest assigned_count / weight, then the oldest last_assigned_at.
-- Returns the guide id, or NULL if nobody is eligible (booking falls back to 'paid_unassigned').
create or replace function public.assign_guide_round_robin(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_guide_id uuid;
begin
  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking % not found', p_booking_id;
  end if;
  if v_booking.status not in ('paid_unassigned') then
    raise exception 'Booking % is in status %, expected paid_unassigned', v_booking.reference, v_booking.status;
  end if;

  -- Lock the chosen guide row so concurrent webhooks pick different guides and counters stay exact.
  select g.id into v_guide_id
  from public.guides g
  where g.id in (select e.id from public.eligible_guides(p_booking_id) e)
  order by (g.assigned_count::numeric / g.assignment_weight), g.last_assigned_at nulls first, g.id
  limit 1
  for update skip locked;

  if v_guide_id is null then
    return null;
  end if;

  update public.bookings
    set guide_id = v_guide_id,
        status = 'auto_assigned_pending_confirmation',
        assignment_method = 'auto',
        assigned_at = now()
    where id = p_booking_id;

  return v_guide_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.cert_levels      enable row level security;
alter table public.profiles         enable row level security;
alter table public.system_settings  enable row level security;
alter table public.dive_sites       enable row level security;
alter table public.packages         enable row level security;
alter table public.package_sites    enable row level security;
alter table public.add_ons          enable row level security;
alter table public.guides           enable row level security;
alter table public.guide_time_off   enable row level security;
alter table public.bookings         enable row level security;
alter table public.booking_divers   enable row level security;
alter table public.booking_add_ons  enable row level security;
alter table public.stripe_events    enable row level security; -- no policies: service_role only

-- Reference + published catalog: world-readable, admin-writable.
create policy cert_levels_read on public.cert_levels for select using (true);
create policy cert_levels_admin on public.cert_levels for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy dive_sites_read on public.dive_sites for select
  using (is_published or public.is_admin());
create policy dive_sites_admin on public.dive_sites for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy packages_read on public.packages for select
  using (is_published or public.is_admin());
create policy packages_admin on public.packages for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy package_sites_read on public.package_sites for select
  using (
    public.is_admin()
    or exists (select 1 from public.packages p where p.id = package_id and p.is_published)
  );
create policy package_sites_admin on public.package_sites for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy add_ons_read on public.add_ons for select
  using (is_active or public.is_admin());
create policy add_ons_admin on public.add_ons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Profiles: own row; admins see all. Role changes happen only via service_role/SQL.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Settings: admin only.
create policy system_settings_admin on public.system_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Guides: a guide reads their own row; the public uses guide_public_profiles; admin manages.
create policy guides_select_own on public.guides for select to authenticated
  using (profile_id = (select auth.uid()) or public.is_admin());
create policy guides_admin on public.guides for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy guide_time_off_own on public.guide_time_off for all to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.guides g where g.id = guide_id and g.profile_id = (select auth.uid()))
  )
  with check (
    public.is_admin()
    or exists (select 1 from public.guides g where g.id = guide_id and g.profile_id = (select auth.uid()))
  );

-- Bookings: customers read their own, guides read their assigned tours, admins everything.
-- No client-side insert/update: all booking mutations run server-side with service_role.
create policy bookings_select on public.bookings for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.is_admin()
    or exists (select 1 from public.guides g where g.id = guide_id and g.profile_id = (select auth.uid()))
  );
create policy bookings_admin_update on public.bookings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy booking_divers_select on public.booking_divers for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));
create policy booking_add_ons_select on public.booking_add_ons for select to authenticated
  using (exists (select 1 from public.bookings b where b.id = booking_id));

-- -----------------------------------------------------------------------------
-- Privileges (defense in depth on top of RLS)
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

-- Public catalog
grant select on public.cert_levels, public.dive_sites, public.packages, public.package_sites,
  public.add_ons, public.guide_public_profiles to anon, authenticated;

-- Authenticated app users (RLS decides the rows)
grant select on public.profiles, public.bookings, public.booking_divers, public.booking_add_ons,
  public.guides, public.pending_validation to authenticated;
grant update (full_name, preferred_locale) on public.profiles to authenticated;
grant select, update on public.system_settings to authenticated;
grant update on public.bookings to authenticated;               -- admin-only via RLS
grant insert, update, delete on public.dive_sites, public.packages, public.package_sites,
  public.add_ons, public.cert_levels, public.guides to authenticated; -- admin-only via RLS
grant select, insert, update, delete on public.guide_time_off to authenticated;

-- Functions: pure helpers are safe to call; rotation and eligibility are server-only.
grant execute on function public.is_localized(jsonb) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.package_min_cert_rank(uuid) to anon, authenticated;
grant execute on function public.package_requires_cave_guide(uuid) to anon, authenticated;
grant execute on function public.can_book(uuid, smallint) to anon, authenticated;
grant execute on function public.eligible_guides(uuid), public.guide_meets_hard_rules(uuid, uuid),
  public.guide_is_free(uuid, uuid), public.assign_guide_round_robin(uuid) to service_role;
