# ADR 0005: Recommender and booking certification gating

- Status: Accepted (2026-12-18, Delivery Manager)
- Date: 2026-12-16
- Related: SDW-22, SDW-8, SDW-17

## Context

The core safety rule is: never recommend or allow booking a site or package where `min_cert_rank` is higher than the
diver's `cert_rank`. Sprint 1 already enforces it in the database:

- `package_min_cert_rank(package_id)` returns the higher of the package's own floor and its hardest site.
- `can_book(package_id, cert_rank)` is the single yes/no rule.
- Triggers on `booking_divers` and `bookings` reject any row that breaks it, per diver.

Sprint 2 adds the recommender wizard and catalog, which must show the same rule to visitors before they ever reach
a booking. A second implementation of the rule in TypeScript or in UI components could drift from the database and
produce an unsafe recommendation without any test failing.

## Decision

1. **The database is the single source of truth.** The application never compares certification ranks itself. It
   asks Postgres, through `can_book` / `package_min_cert_rank`, or through one new SQL function added in SDW-22 that
   returns packages partitioned into bookable and locked for a given rank.
2. **One server-only module** (planned: `src/lib/safety/gating.ts`) is the only code that calls those functions for
   catalog, wizard and booking. UI components receive an already partitioned result and contain no rank logic.
3. **Filter first, score second.** The wizard computes the bookable set first and ranks matches (highlights, zone,
   preferences) only inside it. A bug in scoring cannot surface a package the diver may not book.
4. **Locked results are explicit.** Packages above the diver's rank appear only in a separate "needs more
   certification" group with the required level and no Book action. They are never mixed into recommendations.
5. **Groups use the lowest certification.** A private group is gated by its least-certified diver, matching the
   per-diver database trigger.
6. **Fail closed.** An unknown or missing certification is treated as rank 0. Any error in the gating call returns no
   recommendations and an error state, never an unfiltered list.
7. **Validate again on submit.** The booking Server Action re-checks `can_book` for every diver. The database
   triggers remain the last line of defense.
8. **Buoyancy is a notice, not a gate.** Sites with `requires_buoyancy_check` (for example Cenote Dreamgate) stay
   bookable at their rank but must show their localized buoyancy notice on the card, in wizard results and in the
   booking summary, with the Divemaster approval requirement.
9. **Cave-guide eligibility is a separate rule.** `requires_cave_guide` affects guide assignment, not diver
   gating, and is not handled here.

## Alternatives considered

- **Re-implement the rule in TypeScript:** faster to write and easier to unit test, but two copies of a safety rule
  will eventually disagree.
- **Rely on the booking triggers only:** safe at the end, but the wizard would still recommend sites a diver cannot
  book, which is the failure we must prevent.
- **Filter on the client:** exposes the full catalog logic and can be bypassed or broken by a stale bundle.

## Consequences

- Positive: one rule, one place; a rule change in a migration changes catalog, wizard and booking together.
- Positive: the guarantee is testable. SDW-22 must include an exhaustive test over certification ranks 0 to 3 and
  every published package, asserting that nothing returned as bookable fails `can_book` and nothing locked passes it.
- Negative: each catalog or wizard request makes a database call for gating. Mitigation: one set-based SQL function
  instead of a call per package, and indexes on `min_cert_rank` already exist.
- Negative: the Postgres integration tests need a database in CI, which the pipeline already provides.

## Addendum (2026-12-18): implementation of SDW-27

Decisions taken while implementing the catalog API. They refine, and do not replace, the decision above.

- **Locked items are visible, never bookable.** `catalog_packages` and `catalog_sites` return every published item
  with `locked` and `min_cert_rank`, sorted with locked items last. A locked item carries no Book action, and a
  direct booking attempt fails.
- **`CERT_TOO_LOW`.** `assertGroupCanBook` calls `can_book_group` and throws `CertTooLowError` (HTTP 403) unless
  the database answers exactly `true`. A missing, null or non-boolean answer is a refusal (fail closed). A database
  error is propagated and never treated as permission.
- **Group rule.** A mixed group is judged by its lowest certification. Empty, NULL and out-of-range (outside 0 to 3)
  rank lists are refused.
- **Package rank.** A package's rank is `package_min_cert_rank`, the greater of the package's own floor and its
  hardest site. The `catalog_packages` function reuses it, so the catalog cannot disagree with the booking triggers.
- **Published-package guard.** A trigger on `bookings` rejects any booking, on insert or on package change, whose
  package is not published (SQLSTATE 23514). Before this, nothing stopped booking an unpublished package.
- **Flags come from the sites.** `is_delicate`, `no_filming` and `requires_cave_guide` are aggregated per package
  from its sites, so the buoyancy notice, the no-filming notice and the cave-guide rule follow the data and are
  not hard-coded in the UI.
- **Input handling.** `cert` must be exactly `0` to `3`. Anything else, or a repeated `cert`, `locale` or `site`
  parameter, is a 400 and never reaches the database. Unexpected database errors return a generic 500.
- **Launch scope.** At launch only the brochure content is published: 9 sites and 19 packages, all in Tulum and
  marked `brochure`. The researched Cozumel sites stay unpublished (see ADR 0001). Publishing is a data change, so
  adding them later needs no code change.
- **Known limits.** Certification is self-declared and verified by the Divemaster at pickup. The public catalog
  endpoints have no rate limiting yet. A booking row inserted without diver rows is not certification-checked;
  the gate sits on the diver rows, and a booking cannot leave `pending_payment` unless divers equal pax.
