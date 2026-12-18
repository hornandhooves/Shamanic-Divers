-- =============================================================================
-- SDW-27 tests: certification-aware catalog, group rule, published-package booking guard.
-- Same conventions as 001: plain SQL, one transaction, rolled back. Run with scripts/test-sql.sh.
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

-- SQLSTATE raised by p_sql, or NULL if it succeeded. Runs as p_role when given.
create function pg_temp.sqlstate_of(p_sql text, p_role text default null) returns text
language plpgsql as $$
begin
  if p_role is not null then
    execute format('set local role %I', p_role);
  end if;
  execute p_sql;
  reset role;
  return null;
exception when others then
  reset role;
  return sqlstate;
end;
$$;

create function pg_temp.count_as(p_sql text, p_role text) returns bigint
language plpgsql as $$
declare v bigint;
begin
  execute format('set local role %I', p_role);
  execute p_sql into v;
  reset role;
  return v;
end;
$$;

-- -----------------------------------------------------------------------------
-- Fixtures mirroring the brochure cases
--   casa      open cenote, rank 0            carwash   cavern, rank 1
--   angelita  deep cenote, rank 2            dreamgate cavern, rank 2, buoyancy-flagged (delicate)
--   tulum-reef ocean reef, rank 0            draft-wall researched, unpublished (never public)
-- -----------------------------------------------------------------------------
insert into public.dive_sites (id, slug, name, zone, site_type, min_cert_rank, summary, requires_buoyancy_check, buoyancy_notice, is_published, verification_status, sort_order) values
  ('11000000-0000-0000-0000-000000000001', 'casa',       'Casa Cenote', 'tulum', 'cenote_open',   0, '{"en":"casa"}',  false, null, true,  'brochure', 1),
  ('11000000-0000-0000-0000-000000000002', 'carwash',    'Carwash',     'tulum', 'cenote_cavern', 1, '{"en":"wash"}',  false, null, true,  'brochure', 2),
  ('11000000-0000-0000-0000-000000000003', 'angelita',   'Angelita',    'tulum', 'cenote_deep',   2, '{"en":"deep"}',  false, null, true,  'brochure', 3),
  ('11000000-0000-0000-0000-000000000004', 'dreamgate',  'Dreamgate',   'tulum', 'cenote_cavern', 2, '{"en":"dream"}', true,  '{"en":"Buoyancy must be demonstrated"}', true, 'brochure', 4),
  ('11000000-0000-0000-0000-000000000005', 'tulum-reef', 'Tulum Reef',  'tulum', 'ocean_reef',    0, '{"en":"reef"}',  false, null, true,  'brochure', 5),
  ('11000000-0000-0000-0000-000000000006', 'draft-wall', 'Draft Wall',  'cozumel', 'ocean_wall',  2, '{"en":"wall"}',  false, null, false, 'researched', 6);

insert into public.packages (id, slug, name, kind, zone, tank_count, min_cert_rank, price_cents, is_published, verification_status, sort_order) values
  ('21000000-0000-0000-0000-000000000001', 'casa-1',           '{"en":"Casa"}',               'first_dive',     'tulum',   1, 0, 260000, true,  'brochure',   1),
  ('21000000-0000-0000-0000-000000000002', 'casa-carwash',     '{"en":"Casa and Carwash"}',   'certified_dive', 'tulum',   2, 1, 300000, true,  'brochure',   2),
  ('21000000-0000-0000-0000-000000000003', 'angelita-carwash', '{"en":"Angelita and Carwash"}','certified_dive','tulum',   2, 2, 350000, true,  'brochure',   3),
  ('21000000-0000-0000-0000-000000000004', 'angelita-dream',   '{"en":"Angelita and Dream"}', 'certified_dive', 'tulum',   2, 2, 350000, true,  'brochure',   4),
  ('21000000-0000-0000-0000-000000000005', 'reef-2',           '{"en":"Reef"}',               'certified_dive', 'tulum',   2, 1, 280000, true,  'brochure',   5),
  ('21000000-0000-0000-0000-000000000006', 'draft-wall-pkg',   '{"en":"Draft wall"}',         'certified_dive', 'cozumel', 2, 2, 400000, false, 'researched', 6);

insert into public.package_sites (package_id, site_id, dive_order) values
  ('21000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 1),
  ('21000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000001', 1),
  ('21000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000002', 2),
  ('21000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000003', 1),
  ('21000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000002', 2),
  ('21000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000003', 1),
  ('21000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000004', 2),
  ('21000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000005', 1),
  ('21000000-0000-0000-0000-000000000006', '11000000-0000-0000-0000-000000000006', 1);

create function pg_temp.mk_booking(p_package uuid, p_pax int, p_rank smallint) returns uuid
language plpgsql as $$
declare b uuid;
begin
  insert into public.bookings (package_id, tour_date, pax, briefing_language, contact_name, contact_email)
  values (p_package, current_date + 7, p_pax, 'en', 'Test', 'test@example.com') returning id into b;
  insert into public.booking_divers (booking_id, full_name, cert_rank)
    select b, 'Diver ' || g, p_rank from generate_series(1, p_pax) g;
  return b;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Input validation
-- -----------------------------------------------------------------------------
select pg_temp.expect(pg_temp.sqlstate_of('select * from public.catalog_packages(7::smallint)') = '22023', 'catalog_packages rejects cert 7');
select pg_temp.expect(pg_temp.sqlstate_of('select * from public.catalog_packages((-1)::smallint)') = '22023', 'catalog_packages rejects cert -1');
select pg_temp.expect(pg_temp.sqlstate_of('select * from public.catalog_sites(4::smallint)') = '22023', 'catalog_sites rejects cert 4');
select pg_temp.expect(pg_temp.sqlstate_of('select * from public.catalog_packages(0::smallint)') is null, 'cert 0 is valid');

-- -----------------------------------------------------------------------------
-- 2. Acceptance case: a Cert 1 diver looking at Carwash packages
-- -----------------------------------------------------------------------------
select pg_temp.expect(
  (select count(*) from public.catalog_packages(1::smallint, 'carwash')) = 2,
  'two packages include Carwash');
select pg_temp.expect(
  (select not locked and min_cert_rank = 1 from public.catalog_packages(1::smallint, 'carwash') where slug = 'casa-carwash'),
  'Cert 1: Casa + Carwash is unlocked');
select pg_temp.expect(
  (select locked and min_cert_rank = 2 from public.catalog_packages(1::smallint, 'carwash') where slug = 'angelita-carwash'),
  'Cert 1: Angelita + Carwash is returned locked with min_cert_rank 2');
select pg_temp.expect(
  (select array_agg(slug order by ordinality) = array['casa-carwash', 'angelita-carwash']
   from (select slug, row_number() over () as ordinality from public.catalog_packages(1::smallint, 'carwash')) t),
  'locked items are returned after unlocked ones');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ select pg_temp.mk_booking('21000000-0000-0000-0000-000000000003', 1, 1::smallint) $q$) = '23514',
  'booking Angelita + Carwash for a Cert 1 diver fails in the database (direct insert)');

-- -----------------------------------------------------------------------------
-- 3. No diver context: nothing is locked
-- -----------------------------------------------------------------------------
select pg_temp.expect(
  (select count(*) from public.catalog_packages() where locked) = 0 and (select count(*) from public.catalog_packages()) = 6,
  'without cert, locked is false for every item (6 packages seen by the table owner, including the unpublished one)');

-- -----------------------------------------------------------------------------
-- 4. Exhaustive: for every cert rank and every package, locked agrees with can_book (the single rule)
-- -----------------------------------------------------------------------------
do $$
declare
  r smallint;
  bad bigint;
begin
  foreach r in array array[0, 1, 2, 3]::smallint[] loop
    select count(*) into bad
    from public.catalog_packages(r) c
    where c.locked = public.can_book(c.id, r)
       or c.min_cert_rank <> public.package_min_cert_rank(c.id);
    perform pg_temp.expect(bad = 0, format('cert %s: locked is exactly NOT can_book for every package, ranks match', r));
  end loop;
end $$;

select pg_temp.expect((select array_agg(slug order by slug) from public.catalog_packages(0::smallint) where not locked and slug <> 'draft-wall-pkg') = array['casa-1'],
  'Cert 0 can book only the First Dive package');
select pg_temp.expect((select array_agg(slug order by slug) from public.catalog_packages(1::smallint) where not locked and slug <> 'draft-wall-pkg') = array['casa-1', 'casa-carwash', 'reef-2'],
  'Cert 1 can book First Dive, Open Water packages');
select pg_temp.expect((select count(*) from public.catalog_packages(2::smallint) where not locked and slug <> 'draft-wall-pkg') = 5,
  'Cert 2 can book all five brochure-style packages');

-- -----------------------------------------------------------------------------
-- 5. Flags: delicate, no_filming, cave guide; a package inherits them from any of its sites
-- -----------------------------------------------------------------------------
select pg_temp.expect((select is_delicate from public.catalog_packages(null, null, 'angelita-dream')), 'a package with Dreamgate is delicate');
select pg_temp.expect((select not is_delicate from public.catalog_packages(null, null, 'angelita-carwash')), 'a package without a delicate site is not delicate');
select pg_temp.expect((select no_filming from public.catalog_packages(null, null, 'casa-carwash')), 'a cenote package is no-filming');
select pg_temp.expect((select not no_filming from public.catalog_packages(null, null, 'reef-2')), 'an ocean reef package allows filming');
select pg_temp.expect((select requires_cave_guide from public.catalog_packages(null, null, 'casa-carwash')), 'a package with a cavern site requires a cave guide');
select pg_temp.expect((select site_slugs = array['casa', 'carwash'] from public.catalog_packages(null, null, 'casa-carwash')), 'site_slugs follow dive order');
select pg_temp.expect((select is_delicate and buoyancy_notice is not null from public.catalog_sites(null, 'dreamgate')), 'Dreamgate is delicate and carries its notice');
select pg_temp.expect((select no_filming from public.catalog_sites(null, 'casa')) and (select not no_filming from public.catalog_sites(null, 'tulum-reef')), 'site no_filming mirrors cenote vs ocean');

-- -----------------------------------------------------------------------------
-- 6. Sites: locked by rank, sorted after unlocked
-- -----------------------------------------------------------------------------
select pg_temp.expect((select locked from public.catalog_sites(1::smallint, 'angelita')), 'Cert 1: Angelita (rank 2) is a locked site');
select pg_temp.expect((select not locked from public.catalog_sites(1::smallint, 'carwash')), 'Cert 1: Carwash (rank 1) is unlocked');
select pg_temp.expect(
  (select bool_and(not locked) from (select locked, row_number() over () rn from public.catalog_sites(1::smallint)) s
   where rn <= (select count(*) from public.catalog_sites(1::smallint) where not locked)),
  'locked sites come after unlocked sites');

-- -----------------------------------------------------------------------------
-- 7. Public visibility: anonymous visitors never see drafts (RLS applies to the functions)
-- -----------------------------------------------------------------------------
select pg_temp.expect(pg_temp.count_as('select count(*) from public.catalog_packages(1::smallint)', 'anon') = 5, 'anon sees only the 5 published packages');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.catalog_packages(1::smallint) where slug = 'draft-wall-pkg' $q$, 'anon') = 0, 'anon never sees the unpublished package or its price');
select pg_temp.expect(pg_temp.count_as('select count(*) from public.catalog_sites(1::smallint)', 'anon') = 5, 'anon sees only the 5 published sites');
select pg_temp.expect(pg_temp.count_as($q$ select count(*) from public.catalog_sites() where slug = 'draft-wall' $q$, 'anon') = 0, 'anon never sees the draft site');
select pg_temp.expect(
  pg_temp.count_as($q$ select count(*) from public.catalog_packages(1::smallint) where locked and min_cert_rank = 2 $q$, 'anon') = 2,
  'anon still gets locked items with their required level');

-- -----------------------------------------------------------------------------
-- 8. Group rule: the lowest-certified diver decides; fails closed
-- -----------------------------------------------------------------------------
select pg_temp.expect(not public.can_book_group('21000000-0000-0000-0000-000000000003', array[1, 2]::smallint[]), 'group of Cert 1 + Cert 2 cannot book a rank 2 package');
select pg_temp.expect(public.can_book_group('21000000-0000-0000-0000-000000000003', array[2, 3]::smallint[]), 'group of Cert 2 + Cert 3 can book a rank 2 package');
select pg_temp.expect(not public.can_book_group('21000000-0000-0000-0000-000000000003', '{}'::smallint[]), 'empty group cannot book');
select pg_temp.expect(not public.can_book_group('21000000-0000-0000-0000-000000000003', null), 'NULL group cannot book');
select pg_temp.expect(not public.can_book_group('21000000-0000-0000-0000-000000000003', array[2, null]::smallint[]), 'a NULL rank in the group cannot book');
select pg_temp.expect(not public.can_book_group('21000000-0000-0000-0000-000000000001', array[9]::smallint[]), 'an out-of-range rank cannot book');
select pg_temp.expect(not public.can_book_group('99999999-0000-0000-0000-000000000000', array[3]::smallint[]), 'an unknown package cannot be booked');

-- -----------------------------------------------------------------------------
-- 9. Published-package booking guard
-- -----------------------------------------------------------------------------
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ select pg_temp.mk_booking('21000000-0000-0000-0000-000000000006', 1, 3::smallint) $q$) = '23514',
  'booking an unpublished package is rejected even for a Cert 3 diver');
select pg_temp.expect(
  pg_temp.sqlstate_of($q$ select pg_temp.mk_booking('21000000-0000-0000-0000-000000000002', 2, 1::smallint) $q$) is null,
  'booking a published package at the right rank works');
do $$
declare b uuid := pg_temp.mk_booking('21000000-0000-0000-0000-000000000005', 1, 1::smallint);
begin
  perform pg_temp.expect(
    pg_temp.sqlstate_of(format($q$ update public.bookings set package_id = '21000000-0000-0000-0000-000000000006' where id = %L $q$, b)) = '23514',
    'moving a booking to an unpublished package is rejected');
end $$;

rollback;
