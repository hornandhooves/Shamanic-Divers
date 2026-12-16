# ADR 0001: Catalog data sources and confidence tiers

- Status: Proposed (needs Delivery Manager approval)
- Date: 2026-12-16
- Related: SDW-12, SDW-13, SDW-16

## Context

Sprint 1 must not block on stakeholder input, yet the catalog drives safety rules (certification gating, cave-guide
requirement) and prices. We have the Shamanic Divers brochure (authoritative for its 9 sites and 19 packages) and
public information for additional Riviera Maya cenotes and Cozumel sites. No public regulation text exists for
cave-guide requirements or the cenote filming ban, so the company is the source of truth for those rules.

## Decision

Every catalog row carries a `verification_status`:

| Tier              | Meaning                                   | May be published |
| ----------------- | ----------------------------------------- | ---------------- |
| `brochure`        | Taken from the Shamanic Divers brochure   | Yes              |
| `client_verified` | Confirmed by a stakeholder (stamped)      | Yes              |
| `researched`      | Public sources, awaiting stakeholder sign | No               |

1. Prices come only from Shamanic Divers. We never copy competitor prices.
2. Descriptions are written in our own words. `source_urls` records provenance only.
3. If reputable sources conflict, take the higher certification rank and deeper depth (fail safe). A single
   aggregator outlier is noted, not applied.
4. A researched site gets `min_cert_rank` 1 only when its typical profile stays within 18 m, otherwise 2.
5. Researched rows must carry `validation_notes`. They surface in the admin-only `pending_validation` view.
6. Publication is enforced in the database (triggers), not only in application code.
7. The loader never overwrites `verification_status`, `is_published` or `included_in_package` after first insert and
   skips `client_verified` rows, so UAT edits survive re-seeding.

## Consequences

- Positive: Sprint 1 ships with a complete catalog; unverified data cannot reach customers; stakeholder review
  becomes a checklist, not a blocker.
- Negative: stricter ranks than operators advertise may hide sites from some divers until reviewed (accepted: a
  false "too hard" costs a booking, a false "OK" costs safety).
- Maintenance: each source-backed row needs a review pass in UAT.

## Alternatives considered

- Publish researched data with a disclaimer: rejected, safety and pricing liability.
- Wait for stakeholder input: rejected, blocks Sprint 1 for no technical reason.
- Free-form `seed.ts`: rejected in favour of validated YAML plus an idempotent loader.

## Open validation items

Cozumel marine park fee (amount, inclusion); cave-guide rule for deep cenotes; Angelita 35 m versus rank 2; buoyancy
flags on Taak Bi Luum and Taak Bi Ha; Casa Cenote classification; Cozumel ranks; Punta Sur Devil's Throat; C-53
rules; Zapote depth limit.
