-- =============================================================================
-- SDW-29 tests: zones as data (ADR 0006).
-- Same conventions as 001/002: plain SQL, one transaction, rolled back. Run with scripts/test-sql.sh.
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
  reset role;
  return sqlstate;
end;
$$;

-- Error hint raised by p_sql (the API maps hint INVALID_ZONE to a 400), or NULL.
create function pg_temp.hint_of(p_sql text, p_role text default null) returns text
language plpgsql as $$
declare v text;
begin
  if p_role is not null then
    execute format('set local role %I', p_role);
  end if;
  execute p_sql;
  reset role;
  return null;
exception when others then
  get stacked diagnostics v = pg_exception_hint;
  reset role;
  return v;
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

create function pg_temp.text_as(p_sql text, p_role text) returns text
language plpgsql as $$
declare v text;
begin
  execute format('set local role %I', p_role);
  execute p_sql into v;
  reset role;
  return v;
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.dev'),
  ('00000000-0000-0000-0000-0000000000c1', 'customer1@test.dev');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1';

-- Fixtures: one published item in Tulum (published zone) and one in Cozumel (unpublished zone). The Cozumel
-- items are themselves published and brochure-verified, so only the zone gate hides them.
insert into public.dive_sites (id, slug, name, zone, site_type, min_cert_rank, summary, is_published, verification_status) values
  ('13000000-0000-0000-0000-000000000001', 'z-tulum-site',   'Tulum site',   'tulum',   'cenote_open', 0, '{"en":"t"}', true, 'brochure'),
  ('13000000-0000-0000-0000-000000000002', 'z-cozumel-site', 'Cozumel site', 'cozumel', 'ocean_reef',  0, '{"en":"c"}', true, 'brochure');

insert into public.packages (id, slug, name, kind, zone, tank_count, min_cert_rank, price_cents, is_published, verification_status, pickup_time) values
  ('23000000-0000-0000-0000-000000000001', 'z-tulum-pkg',        '{"en":"T"}',  'first_dive',     'tulum',   1, 0, 100000, true, 'brochure', null),
  ('23000000-0000-0000-0000-000000000002', 'z-tulum-early-pkg',  '{"en":"TE"}', 'first_dive',     'tulum',   1, 0, 100000, true, 'brochure', '07:00'),
  ('23000000-0000-0000-0000-000000000003', 'z-cozumel-pkg',      '{"en":"C"}',  'certified_dive', 'cozumel', 2, 1, 200000, true, 'brochure', null);

insert into public.package_sites (package_id, site_id, dive_order) values
  ('23000000-0000-0000-0000-000000000001', '13000000-0000-0000-0000-000000000001', 1),
  ('23000000-0000-0000-0000-000000000002', '13000000-0000-0000-0000-000000000001', 1),
  ('23000000-0000-0000-0000-000000000003', '13000000-0000-0000-0000-000000000002', 1);

insert into public.fees (code, name, zone, amount_cents, basis, included_in_package, is_published, verification_status) values
  ('z_cozumel_fee', '{"en":"Marine park"}', 'cozumel', 5000, 'per_diver', false, true, 'brochure'),
  ('z_all_fee',     '{"en":"Everywhere"}',  null,      1000, 'per_diver', false, true, 'brochure');

-- -----------------------------------------------------------------------------
-- 1. Launch state
-- -----------------------------------------------------------------------------
select pg_temp.expect((select is_published from public.zones where code = 'tulum'), 'launch: Tulum is published');
select pg_temp.expect(not exists (select 1 from public.zones where code in ('riviera_maya', 'cozumel') and is_published),
  'launch: Riviera Maya and Cozumel are not published');
select pg_temp.expect((select default_pickup_time from public.zones where code = 'tulum') = '08:30',
  'Tulum default pickup is the brochure 08:30');
select pg_temp.expect(pg_temp.count_as('select count(*) from public.zones', 'anon') = 1, 'anon sees only published zones');
select pg_temp.expect(pg_temp.count_as('select count(*) from public.zones', 'authenticated', '00000000-0000-0000-0000-0000000000a1') = 3,
  'admin sees every zone');

-- -----------------------------------------------------------------------------
-- 2. Public only if the zone AND the item are published
-- -----------------------------------------------------------------------------
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.dive_sites where slug like 'z-%' $q$, 'anon') = 1,
  'a published site in an unpublished zone is hidden from anon');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.packages where slug like 'z-%' $q$, 'anon') = 2,
  'a published package in an unpublished zone is hidden from anon');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.fees where code in ('z_cozumel_fee', 'z_all_fee') $q$, 'anon') = 1,
  'a fee for an unpublished zone is hidden; an all-zone fee stays public');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.package_sites where package_id = '23000000-0000-0000-0000-000000000003' $q$, 'anon') = 0,
  'package links of an unpublished zone are hidden');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.packages where slug like 'z-%' $q$, 'authenticated', '00000000-0000-0000-0000-0000000000a1') = 3,
  'admin still sees items of unpublished zones');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.catalog_packages() where slug like 'z-%' $q$, 'anon') = 2,
  'catalog_packages omits unpublished zones for anon');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.catalog_sites() where slug like 'z-%' $q$, 'anon') = 1,
  'catalog_sites omits unpublished zones for anon');

-- -----------------------------------------------------------------------------
-- 3. Zone filter and identical error for unknown and unpublished zones
-- -----------------------------------------------------------------------------
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.catalog_packages(null, null, null, 'tulum') where slug like 'z-%' $q$, 'anon') = 2,
  'zone filter keeps only packages of that zone');
select pg_temp.expect(pg_temp.hint_of($q$ select * from public.catalog_packages(null, null, null, 'cozumel') $q$, 'anon') = 'INVALID_ZONE',
  'an unpublished zone is rejected with INVALID_ZONE');
select pg_temp.expect(pg_temp.hint_of($q$ select * from public.catalog_packages(null, null, null, 'atlantis') $q$, 'anon') = 'INVALID_ZONE',
  'an unknown zone is rejected with INVALID_ZONE');
select pg_temp.expect(pg_temp.sqlstate_of($q$ select * from public.catalog_sites(null, null, 'cozumel') $q$, 'anon') = '22023',
  'sites: an unpublished zone is rejected with 22023');
select pg_temp.expect(pg_temp.hint_of($q$ select * from public.catalog_sites(null, null, 'atlantis') $q$, 'anon') = 'INVALID_ZONE',
  'sites: an unknown zone is rejected with INVALID_ZONE');

select pg_temp.expect((select count(*) from public.catalog_zones()) = 3, 'catalog_zones lists every visible zone (as the owner)');
select pg_temp.expect(pg_temp.count_as('select count(*) from public.catalog_zones()', 'anon') = 1, 'catalog_zones lists only published zones for anon');
select pg_temp.expect(pg_temp.text_as($q$ select package_count::text from public.catalog_zones() where code = 'tulum' $q$, 'anon') = '2',
  'catalog_zones counts the visible packages of a zone');

-- -----------------------------------------------------------------------------
-- 4. Pickup: package override, else zone default
-- -----------------------------------------------------------------------------
select pg_temp.expect((select pickup_time from public.catalog_packages(null, null, 'z-tulum-pkg')) = '08:30', 'pickup falls back to the zone default');
select pg_temp.expect((select pickup_time from public.catalog_packages(null, null, 'z-tulum-early-pkg')) = '07:00', 'a package pickup overrides the zone default');
select pg_temp.expect((select pickup_time from public.catalog_packages(null, null, 'z-cozumel-pkg')) is null, 'no pickup is defined until the zone sets one');

-- -----------------------------------------------------------------------------
-- 5. Launching a zone is a data change only (no code, no migration)
-- -----------------------------------------------------------------------------
update public.zones set is_published = true, default_pickup_time = '07:15' where code = 'cozumel';
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.catalog_packages(null, null, null, 'cozumel') $q$, 'anon') = 1,
  'publishing Cozumel makes its package appear');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.catalog_sites(null, null, 'cozumel') where slug = 'z-cozumel-site' $q$, 'anon') = 1,
  'publishing Cozumel makes its site appear');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.fees where code = 'z_cozumel_fee' $q$, 'anon') = 1,
  'publishing Cozumel makes its fee appear');
select pg_temp.expect((select pickup_time from public.catalog_packages(null, null, 'z-cozumel-pkg')) = '07:15', 'the new zone pickup applies');
update public.zones set is_published = false where code = 'cozumel';
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.packages where slug = 'z-cozumel-pkg' $q$, 'anon') = 0,
  'unpublishing the zone hides everything again');

-- -----------------------------------------------------------------------------
-- 6. Booking guard: no new bookings in an unpublished zone
-- -----------------------------------------------------------------------------
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.bookings (package_id, tour_date, pax, briefing_language, contact_name, contact_email)
  values ('23000000-0000-0000-0000-000000000003', current_date + 30, 1, 'en', 'T', 't@example.com') $q$) = '23514',
  'a booking in an unpublished zone is rejected, even for a published package');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.bookings (package_id, tour_date, pax, briefing_language, contact_name, contact_email)
  values ('23000000-0000-0000-0000-000000000001', current_date + 30, 1, 'en', 'T', 't@example.com') $q$) is null,
  'a booking in a published zone is accepted');

-- -----------------------------------------------------------------------------
-- 7. Integrity: foreign keys, code format, zone writes
-- -----------------------------------------------------------------------------
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.dive_sites (slug, name, zone, site_type, min_cert_rank, summary)
  values ('z-bad', 'Bad', 'atlantis', 'ocean_reef', 0, '{"en":"x"}') $q$) = '23503', 'a site in an unknown zone is rejected (foreign key)');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.packages (slug, name, kind, zone, tank_count, min_cert_rank, price_cents)
  values ('z-bad-pk', '{"en":"x"}', 'first_dive', 'atlantis', 1, 0, 100) $q$) = '23503', 'a package in an unknown zone is rejected (foreign key)');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.zones (code, name) values ('Bad Code', '{"en":"x"}') $q$) = '23514',
  'zone codes must be lowercase slugs');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.zones (code, name) values ('no_english', '{"es":"x"}') $q$) = '23514',
  'zone names need an English text');
select pg_temp.expect(pg_temp.sqlstate_of($q$ delete from public.zones where code = 'tulum' $q$) = '23503',
  'a zone in use cannot be deleted');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.zones (code, name) values ('playa', '{"en":"Playa"}') $q$, 'anon') = '42501',
  'anon cannot create zones');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.zones (code, name) values ('playa', '{"en":"Playa"}') $q$, 'authenticated', '00000000-0000-0000-0000-0000000000c1') = '42501',
  'a customer cannot create zones');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.zones (code, name) values ('playa', '{"en":"Playa"}') $q$, 'authenticated', '00000000-0000-0000-0000-0000000000a1') is null,
  'an admin can create a zone');
select pg_temp.expect((select not is_published from public.zones where code = 'playa'), 'a new zone is unpublished by default');

-- -----------------------------------------------------------------------------
-- 8. Guide zones
-- -----------------------------------------------------------------------------
insert into public.guides (id, slug, display_name, languages, max_cert_rank, is_active, is_placeholder) values
  ('33000000-0000-0000-0000-000000000001', 'z-guide-both',  'Both Zones',  '{en,es}', 3, true,  false),
  ('33000000-0000-0000-0000-000000000002', 'z-guide-none',  'No Zone',     '{en}',    3, false, false);
insert into public.guide_zones (guide_id, zone_code) values
  ('33000000-0000-0000-0000-000000000001', 'tulum'),
  ('33000000-0000-0000-0000-000000000001', 'cozumel');

select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.guide_zones (guide_id, zone_code)
  values ('33000000-0000-0000-0000-000000000002', 'atlantis') $q$) = '23503', 'a guide cannot be linked to an unknown zone');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.guide_zones (guide_id, zone_code)
  values ('33000000-0000-0000-0000-000000000001', 'tulum') $q$) = '23505', 'a guide-zone pair is unique');
select pg_temp.expect(pg_temp.text_as($q$ select array_to_string(zones, ',') from public.guide_public_profiles where slug = 'z-guide-both' $q$, 'anon') = 'tulum',
  'the public guide view lists only published zones');
select pg_temp.expect(pg_temp.sqlstate_of($q$ insert into public.guide_zones (guide_id, zone_code)
  values ('33000000-0000-0000-0000-000000000002', 'tulum') $q$, 'authenticated', '00000000-0000-0000-0000-0000000000c1') = '42501',
  'a customer cannot assign guide zones');
select pg_temp.expect(pg_temp.sqlstate_of('select * from public.guide_zones', 'anon') = '42501', 'anon cannot read guide_zones directly');

-- An active guide needs at least one zone. The rule is deferred to commit, so force it here.
insert into public.guides (id, slug, display_name, languages, max_cert_rank, is_active) values
  ('33000000-0000-0000-0000-000000000003', 'z-guide-orphan', 'Orphan', '{en}', 1, true);
select pg_temp.expect(pg_temp.sqlstate_of('set constraints guides_require_zone immediate') = '23514',
  'an active guide without a zone is rejected at commit');
set constraints guides_require_zone deferred;
delete from public.guides where id = '33000000-0000-0000-0000-000000000003';

select pg_temp.expect(pg_temp.sqlstate_of($q$
  delete from public.guide_zones where guide_id = '33000000-0000-0000-0000-000000000001' and zone_code = 'tulum';
  delete from public.guide_zones where guide_id = '33000000-0000-0000-0000-000000000001' and zone_code = 'cozumel';
  set constraints guide_zones_require_zone immediate $q$) = '23514',
  'removing the last zone of an active guide is rejected at commit');
set constraints guide_zones_require_zone deferred;
insert into public.guide_zones (guide_id, zone_code) values ('33000000-0000-0000-0000-000000000001', 'tulum')
  on conflict do nothing;
select pg_temp.expect(pg_temp.sqlstate_of('set constraints all immediate') is null, 'an inactive guide may have no zone, and an active guide with a zone passes');
set constraints all deferred;

-- Eligibility follows guide_zones: the guide works in Tulum only after the delete above, so a Tulum
-- booking can use them and a Cozumel one cannot.
do $$
declare b uuid; v_ok boolean;
begin
  insert into public.bookings (package_id, tour_date, pax, briefing_language, contact_name, contact_email)
    values ('23000000-0000-0000-0000-000000000001', current_date + 60, 1, 'en', 'T', 't@example.com') returning id into b;
  perform pg_temp.expect(public.guide_meets_hard_rules('33000000-0000-0000-0000-000000000001', b),
    'a guide linked to the package zone meets the zone rule');
  delete from public.guide_zones where guide_id = '33000000-0000-0000-0000-000000000001';
  perform pg_temp.expect(not public.guide_meets_hard_rules('33000000-0000-0000-0000-000000000001', b),
    'a guide with no link to the package zone is not eligible');
end;
$$;

rollback;
