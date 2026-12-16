-- =============================================================================
-- 003: placeholder guides
-- =============================================================================
-- Until the real Divemasters are onboarded, the seed loads fake guides so the assignment engine can be
-- tested. They must never appear on the public site, so the public view excludes them.
alter table public.guides add column is_placeholder boolean not null default false;
comment on column public.guides.is_placeholder is
  'Fake guide used for development and UAT. Hidden from guide_public_profiles; delete or replace before launch.';

create or replace view public.guide_public_profiles as
  select id, slug, display_name, title, bio, photo_path, languages, zones, is_cave_certified, max_cert_rank
  from public.guides
  where is_active and not is_placeholder;
