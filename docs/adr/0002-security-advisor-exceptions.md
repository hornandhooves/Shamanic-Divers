# ADR 0002: Accepted Supabase security advisor findings

- Status: Proposed (needs Delivery Manager approval)
- Date: 2026-12-16
- Related: SDW-4, SDW-16

## Context

The Supabase advisors flagged four items on the dev project after the first migrations. Each was reviewed.

## Decision

| Finding                                                  | Decision                                                                                                                                                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `guide_public_profiles` is a security-definer view       | Accept. It is the only way anonymous visitors see guides without table access, and it exposes only public columns and hides inactive guides and placeholders. Revisit if guide data becomes sensitive. |
| `is_admin()` is executable by `anon` and `authenticated` | Accept. RLS policies call it with the caller's privileges. It returns only whether the caller is an admin.                                                                                             |
| `stripe_events` has RLS enabled and no policies          | Accept. The table is service-role only by design.                                                                                                                                                      |
| Duplicate permissive policies and unindexed foreign keys | Fixed in migration `20261216000002`: admin policies split per write action, 9 covering indexes added.                                                                                                  |

## Consequences

- Positive: the exceptions are explicit, so the next review does not rediscover them.
- Negative: the view stays an ERROR-level advisor finding. Mitigation: keep its column list minimal and covered by
  tests (the SQL suite asserts what anonymous users can see).
- Re-evaluate when guide profiles gain private fields or when a customer-facing guide API is built.
