-- =============================================================================
-- 002_fees.sql: mandatory per-zone fees (e.g. Cozumel marine park), kept out of package prices
-- =============================================================================
-- Why a table: whether a fee is included in a package price is a commercial decision that is
-- still open. Modelling it separately means flipping one flag, with no pricing logic change.
create table public.fees (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name jsonb not null check (public.is_localized(name)),
  description jsonb check (description is null or public.is_localized(description)),
  zone public.zone_code,                       -- NULL = applies in every zone
  amount_cents integer not null check (amount_cents >= 0),
  currency char(3) not null default 'MXN' check (currency = 'MXN'),
  basis text not null check (basis in ('per_diver', 'per_diver_per_day', 'per_booking')),
  included_in_package boolean,                 -- NULL = not yet decided by the client
  verification_status public.verification_status not null default 'researched',
  source_urls text[] not null default '{}',
  validation_notes text,
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fees_publish_requires_verified check (
    not is_published or verification_status in ('brochure', 'client_verified')
  ),
  -- A fee whose inclusion is undecided cannot be shown to customers.
  constraint fees_publish_requires_decision check (not is_published or included_in_package is not null)
);

create trigger fees_set_updated_at before update on public.fees
  for each row execute function public.set_updated_at();
create trigger fees_stamp_verification
  before insert or update of verification_status on public.fees
  for each row execute function public.stamp_verification();

alter table public.fees enable row level security;
create policy fees_read on public.fees for select using (is_published or public.is_admin());
create policy fees_admin on public.fees for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.fees from anon, authenticated;
grant select on public.fees to anon, authenticated;
grant insert, update, delete on public.fees to authenticated;   -- admin-only via RLS

-- Extend the admin UAT checklist to fees (same columns, one more branch).
create or replace view public.pending_validation with (security_invoker = true) as
  select 'dive_site'::text as entity, s.id, s.slug, s.name as label,
         s.verification_status, s.validation_notes, s.source_urls
  from public.dive_sites s
  where public.is_admin() and (s.verification_status = 'researched' or s.validation_notes is not null)
  union all
  select 'package'::text, p.id, p.slug, p.name ->> 'en',
         p.verification_status, p.validation_notes, p.source_urls
  from public.packages p
  where public.is_admin() and (p.verification_status = 'researched' or p.validation_notes is not null)
  union all
  select 'fee'::text, f.id, f.code, f.name ->> 'en',
         f.verification_status, f.validation_notes, f.source_urls
  from public.fees f
  where public.is_admin() and (f.verification_status = 'researched' or f.validation_notes is not null);

grant select on public.pending_validation to authenticated;
