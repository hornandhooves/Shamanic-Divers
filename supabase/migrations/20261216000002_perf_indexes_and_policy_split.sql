-- =============================================================================
-- 0004 (20261216000002): covering indexes for foreign keys + one permissive SELECT policy per role
-- =============================================================================
-- Source: Supabase performance advisors (unindexed_foreign_keys, multiple_permissive_policies).

-- Foreign keys without a covering index (joins and ON DELETE checks scan the child table otherwise).
create index if not exists bookings_package_idx on public.bookings (package_id);
create index if not exists booking_add_ons_add_on_idx on public.booking_add_ons (add_on_id);
create index if not exists booking_divers_cert_rank_idx on public.booking_divers (cert_rank);
create index if not exists dive_sites_min_cert_rank_idx on public.dive_sites (min_cert_rank);
create index if not exists packages_min_cert_rank_idx on public.packages (min_cert_rank);
create index if not exists guides_max_cert_rank_idx on public.guides (max_cert_rank);
create index if not exists dive_sites_verified_by_idx on public.dive_sites (verified_by) where verified_by is not null;
create index if not exists packages_verified_by_idx on public.packages (verified_by) where verified_by is not null;
create index if not exists fees_verified_by_idx on public.fees (verified_by) where verified_by is not null;

-- Admin "for all" policies also grant SELECT, so every SELECT evaluated two permissive policies.
-- Each table's read policy already includes "or public.is_admin()" (cert_levels is open to everyone),
-- so the admin policy only needs to cover writes.
do $$
declare
  t text;
begin
  foreach t in array array['add_ons', 'cert_levels', 'dive_sites', 'fees', 'guides', 'package_sites', 'packages']
  loop
    execute format('drop policy %I on public.%I', t || '_admin', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check ((select public.is_admin()))',
      t || '_admin_insert', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))',
      t || '_admin_update', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using ((select public.is_admin()))',
      t || '_admin_delete', t);
  end loop;
end $$;
