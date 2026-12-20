# ADR 0007: Security baseline and rate limiting

Status: Proposed (2026-12-20). Ticket: SDW-38 (Part A).

## Context

The public catalog API (`/api/v1/catalog/*`) is open to the internet, and booking, Stripe and admin routes arrive in Sprint 3. We need a baseline now that does not depend on accounts we do not have yet, and a rate-limit design that survives serverless hosting.

## Decision

1. **Security headers** on every route: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and HSTS in production. The Content Security Policy is **report-only** until the UI and the Stripe redirect exist; enforce it when it has been tuned.
2. **Rate limiting** behind a `RateLimitStore` interface, fixed window per client address and per surface. Catalog limit: 120 requests per minute (tourists share hotel addresses; cached responses rarely reach the limiter). Stricter booking limits come in Part B.
3. **Store:** Upstash Redis (REST) in production, chosen on 2026-12-20; in-memory store for local development and tests. At our volume the free tier (500K commands per month) is expected to cover it; set a monthly budget cap if moving to pay-as-you-go.
4. **Fail open:** if the store is unreachable, requests are allowed and the error is logged. A limiter outage must never stop a customer from booking.
5. **Client address:** use the hosting proxy's header (`x-vercel-forwarded-for`, then `x-real-ip`). A client-supplied `X-Forwarded-For` is only a fallback and is spoofable; revisit when the host is final (SDW-39).
6. **Secrets guard** in CI: fails on tracked `.env*` files and key-shaped strings.

## Consequences

- Benefits: protection with no new account for Part A; the store can be swapped without touching routes; cost is expected to be $0 at launch volume.
- Costs: the in-memory store is only a soft limit on serverless (it resets per instance), so production must set the Upstash variables. Fixed windows allow short bursts at window edges.
- Alternatives rejected: a Postgres counter table (adds load to the database on a public endpoint); in-memory only (not shared across instances).

## Follow-ups (Part B)

Booking-creation limits and bot check, caps on unpaid holds per address and email, webhook failure alerts, Stripe reconciliation, GDPR/CCPA deletion routine.
