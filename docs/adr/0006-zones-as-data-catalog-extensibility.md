# ADR 0006: Zones as data, so the catalog can grow without code changes

- Status: Accepted (2026-12-18, Delivery Manager)
- Date: 2026-12-18
- Related: SDW-29 (implementation), SDW-27, SDW-21, SDW-6, SDW-12, ADR 0001, ADR 0005

## Context

The platform launches with the brochure content only: 9 sites and 19 packages, all in Tulum. The business expects to
add cenotes and whole diving areas later (Riviera Maya sites, Cozumel, possibly Playa del Carmen, Akumal or Isla
Mujeres). The goal is that adding a site or an area is a data and admin action, not a developer task.

What already scales:

- A new site is a row in `dive_sites` plus `package_sites` links. Certification gating (ADR 0005), buoyancy and
  no-filming flags, and the cave-guide rule all derive from that data.
- Nothing is public until `verification_status` is `brochure` or `client_verified`.
- Translations are localized JSONB maps with an `en` fallback.

What does not scale:

1. `zone_code` is a Postgres enum used by `dive_sites`, `packages`, `fees` and `guides.zones[]`. A new area needs a
   migration and regenerated types, and a zone carries no attributes of its own.
2. Pickup time (08:30) and meeting point are global rules, but they are really per area. Cozumel is ferry based.
3. An area cannot be switched on or off as a unit. Launching one means flipping every site and package.
4. The catalog API has no zone filter, so a UI would filter on the client as the catalog grows.
5. `guides.zones[]` is an array of an enum. An array cannot carry a foreign key, so a guide could reference a zone
   that does not exist once zones become data.

The change is cheapest now. There are no live bookings, and every later booking, guide assignment and fee makes a
migration slower and riskier.

## Decision

1. **Zones become a table.** `public.zones` has `code text primary key` (lowercase slug, existing values kept:
   `tulum`, `riviera_maya`, `cozumel`), `name jsonb` (localized, `en` required), `is_published boolean default false`,
   `timezone text`, `default_pickup_time time`, `pickup_notes jsonb`, `sort_order int`, timestamps. Keeping the
   existing codes means the API values and seed data do not change.
2. **Foreign keys everywhere.** `dive_sites.zone`, `packages.zone` and `fees.zone` (nullable, meaning every zone)
   reference `zones.code`. The enum is dropped after migration.
3. **Guide zones become a join table.** `guide_zones(guide_id, zone_code)` replaces `guides.zones[]`. Eligibility
   (`guide_is_eligible`) and the public guides view read from it. A guide must have at least one zone, enforced when
   a guide is activated.
4. **A zone is public only if `is_published`.** The catalog functions and the public row-level security policies
   require the item's zone to be published, in addition to the item's own publish gate. Both must hold. Launch state:
   only `tulum` is published.
5. **Pickup rules move to the zone.** The 08:30 default and the meeting point live on the zone. A package may
   override with an optional `pickup_time`. The resolved value is `coalesce(package, zone)`. The "standard
   inclusions" copy stays global for now.
6. **The catalog API gains zones.** `GET /api/v1/catalog/zones` lists published zones, and the other catalog
   endpoints accept `?zone=`. An unknown or unpublished zone returns the same 400 `INVALID_ZONE`, so unpublished
   areas are not revealed.
7. **No zone list in code.** The TypeScript type is `string`, validated against the database at runtime. UI labels,
   ordering and the zone switcher come from the API. Adding an area must not require a deploy.
8. **What stays an enum.** `dive_site_type`, `package_kind` and the certification ranks stay fixed. The safety rules
   depend on them, so a new type is a deliberate, tested change.
9. **Publishing an area is a checklist.** Before setting `is_published` on a zone: at least one verified published
   site and package, at least one eligible guide (zone, certification, language), pickup rules set, and fees
   reviewed. The admin console (Sprint 4/5) shows this checklist.

## Alternatives considered

- **Keep the enum and add values with `alter type ... add value`:** cheapest today, but zones stay attribute-less,
  there is no per-zone publish switch, and the list is repeated in code and types. It fails the "no deploy" goal.
- **Add a country and region hierarchy now:** no current business case. A `region_code` column on `zones` can be
  added later without changing this design.
- **Free-form JSON configuration per zone:** flexible but untyped, and it hides business rules from the database
  and from tests.
- **Make `dive_site_type` a table too:** rejected, see decision 8.

## Consequences

- Positive: a new area is rows plus a checklist, with no migration and no deploy. Launch is one switch.
- Positive: per-zone pickup rules fix a Cozumel problem before it appears.
- Positive: foreign keys prevent typos in zones, and guide eligibility stays in the database.
- Negative: generated types no longer enumerate zones, so zone validity is checked at runtime. Mitigation: a
  shared validator and tests.
- Negative: a one-time migration touches sites, packages, fees, guides, `guide_is_eligible` and the catalog
  functions. Mitigation: do it before bookings exist, in one transaction, with the SQL tests extended first.
- Negative: after launch, a change of this size would need an expand-and-contract rollout. This is why it is
  scheduled now.

## Delivery

Implementation is SDW-29 (size M), sequenced after SDW-27 merges because both change the catalog functions.
Success measures: time to launch a new zone with no code deploy, and migrations needed per new site (target zero).

## Addendum (2026-12-18): implementation of SDW-29

Details settled while implementing. They refine the decision above.

- **Content files.** The YAML files keep a `zone` code per site, package and fee, and a `zones` list per guide. The
  loader checks that every referenced zone exists and fails with a readable message before writing anything. It
  also keeps `guide_zones` in step with each guide file (adds missing links, removes dropped ones).
- **Adding an area** is: insert a row in `zones` (unpublished), load content for it, check the publish checklist,
  then set `is_published`. The loader never publishes a zone.
- **Guide rule.** An active guide must have at least one zone. The check is deferred to commit so a guide and its
  zones can be written in any order in one transaction.
- **Public guide view.** `guide_public_profiles.zones` lists only published zones, so an unpublished area is not
  revealed through a guide.
- **Booking guard.** A booking needs a published package in a published zone, for new bookings and for a package
  change. Existing bookings are not affected if a zone is later unpublished.
- **Invalid zone.** The database raises `22023` with hint `INVALID_ZONE` for an unknown zone and for a zone the
  caller cannot see. Admins can see unpublished zones, so the same call works as a preview for them.
- **Privileges.** The new tables explicitly revoke the broad default privileges Supabase grants, then grant only
  what is needed, with row-level security as the second layer.
- **Zone pickup.** A zone without a `default_pickup_time` returns `pickup_time: null`. Cozumel and Riviera Maya stay
  that way until the client confirms their logistics.
