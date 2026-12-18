-- =============================================================================
-- Schema rule tests: certification gating, guide eligibility, rotation, RLS.
-- Plain SQL (no pgTAP). Run against a database that has the migrations applied:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/001_schema_rules.test.sql
-- Everything runs in one transaction that is rolled back, so it is safe on a seeded DB.
-- Any failed expectation raises an exception and stops the run.
-- =============================================================================
begin;

create function pg_temp.expect(p_ok boolean, p_msg text) returns void
language plpgsql as $$
begin
  if p_ok is not true then
    raise exception 'TEST FAILED: %', p_msg;
  end if;
  raise notice 'ok - %', p_msg;
end;
$$;

-- Returns the SQLSTATE raised by p_sql, or NULL if it succeeded. Runs as p_role/p_uid when given.
create function pg_temp.sqlstate_of(p_sql text, p_role text default null, p_uid uuid default null) returns text
language plpgsql as $$
begin
  if p_role is not null then
    execute format('set local role %I', p_role);
    perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  end if;
  execute p_sql;
  reset role;
  return null;
exception when others then
  return sqlstate;
end;
$$;

create function pg_temp.count_as(p_sql text, p_role text, p_uid uuid default null) returns bigint
language plpgsql as $$
declare v bigint;
begin
  execute format('set local role %I', p_role);
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  execute p_sql into v;
  reset role;
  return v;
end;
$$;

-- Rows affected by a DML statement run as p_role/p_uid (RLS-filtered updates affect 0 rows, no error).
create function pg_temp.rowcount_as(p_sql text, p_role text, p_uid uuid default null) returns bigint
language plpgsql as $$
declare v bigint;
begin
  execute format('set local role %I', p_role);
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  execute p_sql;
  get diagnostics v = row_count;
  reset role;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Fixtures (fixed UUIDs so tests are readable)
-- -----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.dev'),
  ('00000000-0000-0000-0000-0000000000c1', 'customer1@test.dev'),
  ('00000000-0000-0000-0000-0000000000c2', 'customer2@test.dev'),
  ('00000000-0000-0000-0000-0000000000b1', 'guide.plain@test.dev');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'guide' where id = '00000000-0000-0000-0000-0000000000b1';

insert into public.dive_sites (id, slug, name, zone, site_type, min_cert_rank, summary, is_published, verification_status) values
  ('10000000-0000-0000-0000-000000000001', 't-open',   'T Open',   'tulum',   'cenote_open',   0, '{"en":"open"}', true, 'brochure'),
  ('10000000-0000-0000-0000-000000000002', 't-reef',   'T Reef',   'tulum',   'ocean_reef',    0, '{"en":"reef"}', true, 'brochure'),
  ('10000000-0000-0000-0000-000000000003', 't-cavern', 'T Cavern', 'tulum',   'cenote_cavern', 1, '{"en":"cavern"}', true, 'brochure'),
  ('10000000-0000-0000-0000-000000000004', 't-deep',   'T Deep',   'tulum',   'cenote_deep',   2, '{"en":"deep"}', true, 'brochure'),
  ('10000000-0000-0000-0000-000000000005', 't-cave',   'T Cave',   'tulum',   'cenote_cave',   3, '{"en":"cave"}', true, 'brochure'),
  ('10000000-0000-0000-0000-000000000006', 'c-wall',   'C Wall',   'cozumel', 'ocean_wall',    2, '{"en":"wall"}', true, 'brochure');

insert into public.packages (id, slug, name, kind, zone, tank_count, min_cert_rank, price_cents, is_published, verification_status) values
  ('20000000-0000-0000-0000-000000000001', 'p-first',  '{"en":"First"}',  'first_dive',     'tulum',   1, 0, 260000, true, 'brochure'),
  ('20000000-0000-0000-0000-000000000002', 'p-reef',   '{"en":"Reef"}',   'certified_dive', 'tulum',   2, 1, 280000, true, 'brochure'),
  ('20000000-0000-0000-0000-000000000003', 'p-cavern', '{"en":"Cavern"}', 'certified_dive', 'tulum',   2, 1, 300000, true, 'brochure'),
  ('20000000-0000-0000-0000-000000000004', 'p-deep',   '{"en":"Deep"}',   'certified_dive', 'tulum',   2, 1, 350000, true, 'brochure'), -- floor 1, hardest site 2
  ('20000000-0000-0000-0000-000000000005', 'p-wall',   '{"en":"Wall"}',   'certified_dive', 'cozumel', 2, 2, 400000, true, 'brochure'),
  ('20000000-0000-0000-0000-000000000006', 'p-draft',  '{"en":"Draft"}',  'certified_dive', 'tulum',   2, 1, 300000, false, 'researched');
insert into public.package_sites (package_id, site_id) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000004'),
  ('20000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000006'),
  ('20000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-000000000003');

-- These tests exercise cross-zone rules, so every zone is public here. Zone gating has its own file (003).
update public.zones set is_published = true;

insert into public.guides (id, profile_id, slug, display_name, languages, max_cert_rank, is_cave_certified, is_active, assignment_weight) values
  ('30000000-0000-0000-0000-000000000001', null, 'g-cave',     'Cave Guide',   '{en,es}', 3, true,  true,  1),
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000b1', 'g-plain', 'Plain Guide', '{en}', 2, false, true, 1),
  ('30000000-0000-0000-0000-000000000003', null, 'g-es',       'Spanish Guide','{es}',    3, true,  true,  1),
  ('30000000-0000-0000-0000-000000000004', null, 'g-cozumel',  'Cozumel Guide','{en,es}', 3, false, true,  1),
  ('30000000-0000-0000-0000-000000000005', null, 'g-inactive', 'Inactive',     '{en,es}', 3, true,  false, 1),
  ('30000000-0000-0000-0000-000000000006', null, 'g-ow-only',  'Rank1 Guide',  '{en,es}', 1, false, true,  1);

insert into public.guide_zones (guide_id, zone_code) values
  ('30000000-0000-0000-0000-000000000001', 'tulum'),
  ('30000000-0000-0000-0000-000000000002', 'tulum'),
  ('30000000-0000-0000-0000-000000000003', 'tulum'),
  ('30000000-0000-0000-0000-000000000004', 'cozumel'),
  ('30000000-0000-0000-0000-000000000005', 'tulum'),
  ('30000000-0000-0000-0000-000000000006', 'tulum');

-- Booking factory: pending_payment booking with N divers of one rank.
create function pg_temp.mk_booking(p_package uuid, p_lang public.briefing_language, p_date date, p_pax int, p_rank smallint)
returns uuid language plpgsql as $$
declare b uuid;
begin
  insert into public.bookings (package_id, tour_date, pax, briefing_language, contact_name, contact_email)
  values (p_package, p_date, p_pax, p_lang, 'Test', 'test@example.com') returning id into b;
  insert into public.booking_divers (booking_id, full_name, cert_rank)
    select b, 'Diver ' || g, p_rank from generate_series(1, p_pax) g;
  return b;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Static rules
-- -----------------------------------------------------------------------------
select pg_temp.expect(
  (select filming_allowed from public.dive_sites where slug = 't-reef')
  and not (select filming_allowed from public.dive_sites where slug in ('t-open','t-cavern','t-deep','t-cave') limit 1),
  'filming_allowed is false for cenotes and true for ocean sites');
select pg_temp.expect(
  (select count(*) from public.dive_sites where is_cenote <> not filming_allowed) = 0,
  'is_cenote and filming_allowed can never disagree');
select pg_temp.expect(
  (select bool_and(requires_cave_guide) from public.dive_sites where site_type in ('cenote_cavern','cenote_cave','cenote_deep'))
  and not (select bool_or(requires_cave_guide) from public.dive_sites where site_type in ('cenote_open','ocean_reef','ocean_wall')),
  'cavern, cave and deep cenotes require a cave guide; open cenotes and ocean sites do not');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ insert into public.dive_sites (slug, name, zone, site_type, min_cert_rank, summary)
    values ('bad-cave','Bad','tulum','cenote_cave',1,'{"en":"x"}') $q$) = '23514',
  'a full cave site must have min_cert_rank 3');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ insert into public.dive_sites (slug, name, zone, site_type, min_cert_rank, summary, requires_buoyancy_check)
    values ('bad-buoy','Bad','tulum','cenote_cavern',2,'{"en":"x"}', true) $q$) = '23514',
  'buoyancy-flagged site must carry a notice');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ insert into public.add_ons (code, name, price_cents) values ('x','{"es":"solo es"}',100) $q$) = '23514',
  'localized text requires an "en" entry');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ insert into public.add_ons (code, name, price_cents) values ('y','{"en":"x","it":"y"}',100) $q$) = '23514',
  'localized text rejects locales outside en/es/fr/de/ru');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ insert into public.packages (slug,name,kind,zone,tank_count,min_cert_rank,price_cents)
    values ('bad-pk','{"en":"x"}','certified_dive','tulum',2,0,100) $q$) = '23514',
  'certified_dive packages cannot have min_cert_rank 0');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ insert into public.guides (slug,display_name,languages,max_cert_rank)
    values ('bad-g2','X','{}',1) $q$) = '23514',
  'guides need at least one briefing language');

-- -----------------------------------------------------------------------------
-- 2. Certification gating matrix: every package x every rank
-- -----------------------------------------------------------------------------
select pg_temp.expect(
  (select bool_and(public.can_book(p.id, r.rank) = (r.rank >= public.package_min_cert_rank(p.id)))
   from public.packages p cross join public.cert_levels r),
  'can_book matches rank >= effective minimum for every package and rank');
select pg_temp.expect(
  public.package_min_cert_rank('20000000-0000-0000-0000-000000000004') = 2,
  'effective minimum is the hardest site when higher than the package floor');
select pg_temp.expect(
  public.package_min_cert_rank('20000000-0000-0000-0000-000000000002') = 1
  and not public.can_book('20000000-0000-0000-0000-000000000002', 0::smallint),
  'an uncertified diver cannot book a certified reef package even though the reef site is rank 0');
select pg_temp.expect(
  public.can_book('20000000-0000-0000-0000-000000000001', 0::smallint),
  'an uncertified diver can book Discover Scuba');
select pg_temp.expect(
  public.can_book(null, 3::smallint) = false and public.can_book('20000000-0000-0000-0000-000000000001', null) = false,
  'can_book is false (never null) on unknown package or unknown rank');

-- Trigger enforcement
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ select pg_temp.mk_booking('20000000-0000-0000-0000-000000000002','en', current_date + 7, 2, 0::smallint) $q$) = '23514',
  'inserting rank-0 divers on a certified package is rejected');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ select pg_temp.mk_booking('20000000-0000-0000-0000-000000000004','en', current_date + 7, 1, 1::smallint) $q$) = '23514',
  'rank-1 diver is rejected on a package whose hardest site is rank 2');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ select pg_temp.mk_booking('20000000-0000-0000-0000-000000000004','en', current_date + 7, 3, 2::smallint) $q$) is null,
  'rank-2 divers are accepted on the deep package');

do $$
declare b uuid;
begin
  b := pg_temp.mk_booking('20000000-0000-0000-0000-000000000003', 'en', current_date + 10, 2, 1::smallint);
  perform pg_temp.expect(
    pg_temp.sqlstate_of(format($q$ update public.bookings set package_id = '20000000-0000-0000-0000-000000000004' where id = %L $q$, b)) = '23514',
    'changing to a harder package re-checks existing divers');
  perform pg_temp.expect(
    pg_temp.sqlstate_of(format($q$ update public.booking_divers set cert_rank = 0 where booking_id = %L $q$, b)) = '23514',
    'lowering a diver rank below the package requirement is rejected');
  perform pg_temp.expect(
    pg_temp.sqlstate_of(format($q$ update public.bookings set pax = 3, status = 'paid_unassigned', paid_at = now() where id = %L $q$, b)) = '23514',
    'a booking cannot be paid/confirmed while registered divers <> pax');
  perform pg_temp.expect(
    pg_temp.sqlstate_of(format($q$ update public.bookings set status = 'paid_unassigned', paid_at = now() where id = %L $q$, b)) is null,
    'a booking with all divers registered can move to paid_unassigned');
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Guide eligibility (hard rules enforced for manual and auto assignment)
-- -----------------------------------------------------------------------------
do $$
declare
  cavern uuid := pg_temp.mk_booking('20000000-0000-0000-0000-000000000003', 'en', current_date + 20, 2, 1::smallint);
  cavern_es uuid := pg_temp.mk_booking('20000000-0000-0000-0000-000000000003', 'es', current_date + 21, 2, 1::smallint);
  wall uuid := pg_temp.mk_booking('20000000-0000-0000-0000-000000000005', 'en', current_date + 22, 1, 2::smallint);
  deep uuid := pg_temp.mk_booking('20000000-0000-0000-0000-000000000004', 'en', current_date + 24, 1, 2::smallint);
  reef uuid := pg_temp.mk_booking('20000000-0000-0000-0000-000000000002', 'en', current_date + 23, 1, 1::smallint);
  g_cave uuid := '30000000-0000-0000-0000-000000000001';
  g_plain uuid := '30000000-0000-0000-0000-000000000002';
  g_es uuid := '30000000-0000-0000-0000-000000000003';
  g_coz uuid := '30000000-0000-0000-0000-000000000004';
  g_inactive uuid := '30000000-0000-0000-0000-000000000005';
  g_ow uuid := '30000000-0000-0000-0000-000000000006';
begin
  update public.bookings set status = 'paid_unassigned', paid_at = now() where id in (cavern, cavern_es, wall, reef, deep);

  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_plain, cavern)) = '23514',
    'a guide without cave certification cannot take a cavern package');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_plain, deep)) = '23514',
    'a guide without cave certification cannot take a deep-cenote package (rule extended to cenote_deep)');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_es, cavern)) = '23514',
    'a Spanish-only guide cannot take an English-briefing booking');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_cave, cavern_es)) is null,
    'a bilingual cave-certified guide can take a Spanish cavern booking');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_coz, cavern)) = '23514',
    'a guide outside the booking zone is rejected');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_inactive, reef)) = '23514',
    'an inactive guide is rejected');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_ow, wall)) = '23514',
    'a guide whose max_cert_rank is below the package requirement is rejected');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.bookings set guide_id = %L where id = %L', g_coz, wall)) is null,
    'an eligible Cozumel guide is accepted for the Cozumel wall package');
  perform pg_temp.expect(
    pg_temp.sqlstate_of($q$ insert into public.bookings (package_id, tour_date, pax, briefing_language, contact_name, contact_email, guide_id)
      values ('20000000-0000-0000-0000-000000000002', current_date + 30, 1, 'en', 'T', 't@example.com', '30000000-0000-0000-0000-000000000002') $q$) = '23514',
    'guides cannot be set at insert time');
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Rotation counters and weighted round-robin
-- -----------------------------------------------------------------------------
do $$
declare
  g1 uuid := '30000000-0000-0000-0000-000000000001';
  g3 uuid := '30000000-0000-0000-0000-000000000003';
  g6 uuid := '30000000-0000-0000-0000-000000000006';
  b1 uuid; b2 uuid; b3 uuid; b4 uuid;
  picked uuid;
begin
  -- counters follow assignment / reassignment / cancellation (start from a clean rotation state)
  update public.guides set assigned_count = 0, last_assigned_at = null;
  b1 :=pg_temp.mk_booking('20000000-0000-0000-0000-000000000002', 'en', current_date + 40, 1, 1::smallint);
  update public.bookings set status = 'paid_unassigned', paid_at = now() where id = b1;
  update public.bookings set guide_id = g1, status = 'guide_assigned', assignment_method = 'manual' where id = b1;
  perform pg_temp.expect((select assigned_count from public.guides where id = g1) = 1, 'manual assignment increments assigned_count');
  update public.bookings set guide_id = g6 where id = b1;
  perform pg_temp.expect((select assigned_count from public.guides where id = g1) = 0
                     and (select assigned_count from public.guides where id = g6) = 1, 'reassignment moves the count to the new guide');
  update public.bookings set status = 'cancelled' where id = b1;
  perform pg_temp.expect((select assigned_count from public.guides where id = g6) = 0, 'cancellation releases the guide count');

  -- round robin: with every eligible guide at 0, the one with oldest/never assigned wins, then rotation advances
  update public.guides set assigned_count = 0, last_assigned_at = null;
  update public.guides set assigned_count = 3 where id = g1;           -- most loaded
  update public.guides set assigned_count = 1 where id = g3;
  update public.guides set assigned_count = 0 where id = g6;           -- rank-1 guide, can only do rank<=1
  update public.guides set assigned_count = 5 where id = '30000000-0000-0000-0000-000000000002'; -- g-plain, eligible for the reef but busier
  b2 := pg_temp.mk_booking('20000000-0000-0000-0000-000000000002', 'en', current_date + 41, 1, 1::smallint); -- reef, rank 1
  update public.bookings set status = 'paid_unassigned', paid_at = now() where id = b2;
  picked := public.assign_guide_round_robin(b2);
  perform pg_temp.expect(picked = g6, 'round-robin picks the least-loaded eligible guide');
  perform pg_temp.expect((select status from public.bookings where id = b2) = 'auto_assigned_pending_confirmation'
                     and (select assignment_method from public.bookings where id = b2) = 'auto', 'auto assignment sets status and method');

  -- weights: a weight-2 guide is chosen over an equally loaded weight-1 guide
  update public.guides set assigned_count = 2, last_assigned_at = null, assignment_weight = 1 where id in (g1, g3, g6);
  update public.guides set assignment_weight = 2 where id = g3;
  -- Spanish briefing: eligible are g1, g3 (es only) and g6; g-plain speaks English only
  b3 := pg_temp.mk_booking('20000000-0000-0000-0000-000000000002', 'es', current_date + 42, 1, 1::smallint);
  update public.bookings set status = 'paid_unassigned', paid_at = now() where id = b3;
  perform pg_temp.expect(public.assign_guide_round_robin(b3) = g3, 'higher assignment_weight receives work sooner');

  -- soft rules: a guide on time off or already on a tour that day is skipped
  update public.guides set assigned_count = 0, assignment_weight = 1;
  insert into public.guide_time_off (guide_id, starts_on, ends_on) values (g1, current_date + 43, current_date + 45);
  b4 := pg_temp.mk_booking('20000000-0000-0000-0000-000000000003', 'en', current_date + 44, 1, 1::smallint); -- cavern: cave guides only (g1, g3[es only -> no])
  update public.bookings set status = 'paid_unassigned', paid_at = now() where id = b4;
  perform pg_temp.expect(public.assign_guide_round_robin(b4) is null, 'returns NULL when the only eligible guide is on time off');
  perform pg_temp.expect((select status from public.bookings where id = b4) = 'paid_unassigned', 'booking stays paid_unassigned when nobody is eligible');

  -- not callable on a booking in the wrong state
  perform pg_temp.expect(pg_temp.sqlstate_of(format('select public.assign_guide_round_robin(%L)', b2)) is not null,
    'round-robin refuses a booking that is not paid_unassigned');
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Row Level Security and privileges
-- -----------------------------------------------------------------------------
do $$
declare
  admin_id uuid := '00000000-0000-0000-0000-0000000000a1';
  c1 uuid := '00000000-0000-0000-0000-0000000000c1';
  c2 uuid := '00000000-0000-0000-0000-0000000000c2';
  guide_user uuid := '00000000-0000-0000-0000-0000000000b1';
  b_c1 uuid; b_c2 uuid;
begin
  b_c1 := pg_temp.mk_booking('20000000-0000-0000-0000-000000000002', 'en', current_date + 60, 1, 1::smallint);
  b_c2 := pg_temp.mk_booking('20000000-0000-0000-0000-000000000002', 'en', current_date + 61, 1, 1::smallint);
  update public.bookings set user_id = c1 where id = b_c1;
  update public.bookings set user_id = c2 where id = b_c2;
  update public.bookings set status = 'paid_unassigned', paid_at = now() where id = b_c1;
  update public.bookings set guide_id = '30000000-0000-0000-0000-000000000002', status = 'guide_assigned' where id = b_c1;

  -- catalog visibility
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.packages', 'anon') = 5, 'anon sees only published packages');
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.packages', 'authenticated', admin_id) = 6, 'admin sees unpublished packages too');
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.package_sites', 'anon') = 5, 'anon cannot see package_sites of unpublished packages');

  -- anon has no access to private tables
  perform pg_temp.expect(pg_temp.sqlstate_of('select * from public.bookings', 'anon') = '42501', 'anon cannot read bookings');
  perform pg_temp.expect(pg_temp.sqlstate_of('select * from public.guides', 'anon') = '42501', 'anon cannot read the guides table (internal fields)');
  perform pg_temp.expect(pg_temp.sqlstate_of('select * from public.system_settings', 'anon') = '42501', 'anon cannot read system settings');
  perform pg_temp.expect(pg_temp.sqlstate_of('select * from public.stripe_events', 'authenticated', admin_id) = '42501', 'even admins cannot read stripe_events from the client');
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.guide_public_profiles', 'anon') = 5, 'anon reads active guides through the public view');
  perform pg_temp.expect(pg_temp.sqlstate_of('select assigned_count from public.guide_public_profiles', 'anon') = '42703', 'public guide view hides rotation fields');

  -- bookings
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.bookings', 'authenticated', c1) = 1, 'a customer sees only their own booking');
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.booking_divers', 'authenticated', c2) = 1, 'a customer sees only the divers of their own booking');
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.bookings', 'authenticated', guide_user) = 1, 'a guide sees only their assigned booking');
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.bookings', 'authenticated', admin_id) >= 2, 'admin sees all bookings');
  perform pg_temp.expect(pg_temp.sqlstate_of('insert into public.bookings (package_id,tour_date,pax,briefing_language,contact_name,contact_email) values (''20000000-0000-0000-0000-000000000002'', current_date, 1, ''en'', ''x'', ''x@y.zz'')', 'authenticated', c1) = '42501',
    'customers cannot insert bookings directly (server-side only)');
  perform pg_temp.expect(pg_temp.rowcount_as(format('update public.bookings set notes = ''hack'' where id = %L', b_c1), 'authenticated', c1) = 0,
    'customers cannot modify bookings');
  perform pg_temp.expect(pg_temp.rowcount_as(format('update public.bookings set notes = ''admin note'' where id = %L', b_c1), 'authenticated', admin_id) = 1,
    'admins can modify bookings');

  -- privilege escalation and admin-only writes
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.profiles set role = ''admin'' where id = %L', c1), 'authenticated', c1) = '42501',
    'users cannot change their own role');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.profiles set full_name = ''Me'' where id = %L', c1), 'authenticated', c1) is null,
    'users can edit their own name');
  perform pg_temp.expect(pg_temp.count_as('select count(*) from public.profiles', 'authenticated', c1) = 1, 'users read only their own profile');
  perform pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.add_ons (code, name, price_cents) values ('hack','{"en":"x"}',1) $q$, 'authenticated', c1) = '42501',
    'customers cannot write the catalog');
  perform pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.add_ons (code, name, price_cents) values ('dive_computer','{"en":"Dive Computer"}',20000) $q$, 'authenticated', admin_id) is null,
    'admins can write the catalog');
  perform pg_temp.expect(pg_temp.rowcount_as($q$ update public.system_settings set assignment_mode = 'auto_round_robin' $q$, 'authenticated', c1) = 0,
    'customers cannot change assignment_mode');
  perform pg_temp.expect(pg_temp.rowcount_as($q$ update public.system_settings set assignment_mode = 'auto_round_robin' $q$, 'authenticated', admin_id) = 1,
    'admins can change assignment_mode');

  -- server-only functions
  perform pg_temp.expect(pg_temp.sqlstate_of('select public.assign_guide_round_robin(gen_random_uuid())', 'authenticated', c1) = '42501',
    'round-robin assignment is not callable by clients');
  perform pg_temp.expect(pg_temp.sqlstate_of('select public.assign_guide_round_robin(gen_random_uuid())', 'anon') = '42501',
    'round-robin assignment is not callable by anon');
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Data provenance: verification status and publish gate
-- -----------------------------------------------------------------------------
do $$
declare
  admin_id uuid := '00000000-0000-0000-0000-0000000000a1';
  c1 uuid := '00000000-0000-0000-0000-0000000000c1';
  v_site uuid; v_pkg uuid;
begin
  perform pg_temp.expect(
    pg_temp.sqlstate_of($q$ insert into public.dive_sites (slug,name,zone,site_type,min_cert_rank,summary,is_published)
      values ('r-pub','R','tulum','cenote_open',0,'{"en":"x"}', true) $q$) = '23514',
    'a researched (default) dive site cannot be published');
  perform pg_temp.expect(
    pg_temp.sqlstate_of($q$ insert into public.dive_sites (slug,name,zone,site_type,min_cert_rank,summary,is_published,verification_status)
      values ('b-pub','B','tulum','cenote_open',0,'{"en":"x"}', true, 'brochure') $q$) is null,
    'a brochure dive site can be published');

  insert into public.dive_sites (slug,name,zone,site_type,min_cert_rank,summary,validation_notes,source_urls)
    values ('r-draft','Draft','cozumel','ocean_wall',2,'{"en":"x"}','Confirm depth and current','{https://example.org/a}') returning id into v_site;
  perform pg_temp.expect((select verification_status from public.dive_sites where id = v_site) = 'researched'
    and (select verified_at from public.dive_sites where id = v_site) is null, 'new rows default to researched with no verification stamp');

  -- publish consistency
  insert into public.packages (slug,name,kind,zone,tank_count,min_cert_rank,price_cents,verification_status)
    values ('r-pkg','{"en":"x"}','certified_dive','cozumel',2,2,1000,'brochure') returning id into v_pkg;
  insert into public.package_sites (package_id, site_id) values (v_pkg, v_site);
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.packages set is_published = true where id = %L', v_pkg)) = '23514',
    'a package cannot be published while it includes an unpublished site');

  -- stakeholder validation flips the site; the stamp is automatic
  perform pg_temp.expect(pg_temp.rowcount_as(format($q$ update public.dive_sites set verification_status = 'client_verified', is_published = true where id = %L $q$, v_site), 'authenticated', admin_id) = 1,
    'an admin can verify and publish a researched site');
  perform pg_temp.expect((select verified_at is not null and verified_by = admin_id from public.dive_sites where id = v_site),
    'verified_at and verified_by are stamped automatically');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.packages set is_published = true where id = %L', v_pkg)) is null,
    'the package can be published once all its sites are published');
  perform pg_temp.expect(pg_temp.sqlstate_of(format('update public.dive_sites set is_published = false where id = %L', v_site)) = '23514',
    'a site cannot be unpublished while a published package uses it');
  perform pg_temp.expect(pg_temp.sqlstate_of(format($q$ insert into public.package_sites (package_id, site_id)
      values (%L, (select id from public.dive_sites where slug = 'r-draft')) on conflict do nothing $q$, v_pkg)) is null
    , 'sanity: re-adding a published site to a published package is fine');

  -- demoting clears the stamp and forces unpublish first
  perform pg_temp.expect(pg_temp.sqlstate_of(format($q$ update public.dive_sites set verification_status = 'researched' where id = %L $q$, v_site)) = '23514',
    'a published site cannot be demoted to researched without unpublishing');

  -- admin checklist
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.pending_validation where slug = 'r-draft' $q$, 'authenticated', admin_id) = 1,
    'a verified item with open validation notes stays on the checklist');
  update public.dive_sites set validation_notes = null where id = v_site;
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.pending_validation where slug = 'r-draft' $q$, 'authenticated', admin_id) = 0,
    'a verified item with no open notes leaves the checklist');
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.pending_validation $q$, 'authenticated', admin_id) >= 1,
    'admins see items awaiting validation');
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.pending_validation $q$, 'authenticated', c1) = 0,
    'customers see an empty validation checklist');
  perform pg_temp.expect(pg_temp.sqlstate_of($q$ select * from public.pending_validation $q$, 'anon') = '42501',
    'anon cannot read the validation checklist');
end;
$$;

-- -----------------------------------------------------------------------------
-- 7. Fees (e.g. Cozumel marine park placeholder)
-- -----------------------------------------------------------------------------
do $$
declare
  admin_id uuid := '00000000-0000-0000-0000-0000000000a1';
  c1 uuid := '00000000-0000-0000-0000-0000000000c1';
begin
  insert into public.fees (code, name, zone, amount_cents, basis, validation_notes)
    values ('t_park', '{"en":"Park fee"}', 'cozumel', 22500, 'per_diver_per_day', 'Confirm amount and inclusion');
  perform pg_temp.expect((select verification_status = 'researched' and not is_published and included_in_package is null
    from public.fees where code = 't_park'), 'a new fee defaults to researched, unpublished, inclusion undecided');
  perform pg_temp.expect(pg_temp.sqlstate_of($q$ update public.fees set is_published = true where code = 't_park' $q$) = '23514',
    'a researched fee cannot be published');
  perform pg_temp.expect(pg_temp.sqlstate_of($q$ update public.fees set verification_status = 'client_verified', is_published = true where code = 't_park' $q$) = '23514',
    'a verified fee cannot be published while its inclusion is undecided');
  perform pg_temp.expect(pg_temp.sqlstate_of($q$ update public.fees set verification_status = 'client_verified', included_in_package = false, is_published = true where code = 't_park' $q$) is null,
    'a verified fee with a decided inclusion can be published');
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.fees $q$, 'anon') = 1, 'a published fee is world-readable');
  update public.fees set is_published = false, verification_status = 'researched' where code = 't_park';
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.fees $q$, 'anon') = 0, 'an unpublished fee is hidden from anon');
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.fees $q$, 'authenticated', admin_id) = 1, 'admins see unpublished fees');
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.pending_validation where entity = 'fee' $q$, 'authenticated', admin_id) = 1,
    'pending fees appear on the admin checklist');
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.pending_validation where entity = 'fee' $q$, 'authenticated', c1) = 0,
    'customers cannot see the checklist');
  perform pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.fees (code, name, amount_cents, basis) values ('x', '{"en":"x"}', 1, 'weekly') $q$) = '23514',
    'fee basis is restricted');
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Placeholder guides stay off the public site
-- -----------------------------------------------------------------------------
do $$
declare b uuid;
begin
  insert into public.guides (slug, display_name, languages, max_cert_rank, is_placeholder)
    values ('t-ph', 'Placeholder', '{en}', 1, true),
           ('t-real', 'Real', '{en}', 1, false);
  insert into public.guide_zones (guide_id, zone_code)
    select id, 'tulum' from public.guides where slug in ('t-ph', 't-real');
  perform pg_temp.expect((select not is_placeholder from public.guides where slug = 't-real'), 'guides are real by default');
  perform pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.guide_public_profiles where slug in ('t-ph', 't-real') $q$, 'anon') = 1,
    'the public guide directory shows only non-placeholder guides');
  insert into public.dive_sites (slug, name, zone, site_type, min_cert_rank, summary, is_published, verification_status)
    values ('t-ph-site', 'PH', 'tulum', 'ocean_reef', 0, '{"en":"x"}', true, 'brochure');
  insert into public.packages (slug, name, kind, zone, tank_count, min_cert_rank, price_cents, is_published, verification_status)
    values ('t-ph-pkg', '{"en":"x"}', 'certified_dive', 'tulum', 2, 1, 100, true, 'brochure');
  insert into public.package_sites (package_id, site_id)
    select p.id, s.id from public.packages p, public.dive_sites s where p.slug = 't-ph-pkg' and s.slug = 't-ph-site';
  -- Create the booking in its own statement: STABLE functions cannot see rows inserted by the same statement.
  b := pg_temp.mk_booking((select id from public.packages where slug = 't-ph-pkg'), 'en', current_date + 400, 1, 1::smallint);
  perform pg_temp.expect((select count(*) from public.eligible_guides(b) e where e.slug = 't-ph') = 1,
    'placeholder guides remain assignable so the engine can be tested');
end;
$$;

rollback;
