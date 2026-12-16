# ADR 0004: Prototype-before-build gate and scaffold exception

- Status: Accepted (2026-12-16, Delivery Manager)
- Date: 2026-12-16
- Related: SDW-17, SDW-20 to SDW-25

## Context

Building UI before stakeholders agree on it is the most expensive kind of rework. The Sprint 2 prototype (SDW-17) is
built as a Claude Design artifact and reviewed by the UI designer. The Next.js app still needs a foundation (build,
i18n, tokens, typed data client, CI) that does not depend on any screen design.

## Decision

1. **Gate:** no production UI screens or feature components are written until the UI designer approves the SDW-17
   prototype in writing (a Jira comment on SDW-17 is sufficient and is the record).
2. **Exception:** the scaffold (SDW-20) may proceed in parallel. It may contain only the build and tooling, locale
   routing, design tokens from the identity in CLAUDE.md, a typed Supabase client, CI, and a locale-aware
   placeholder shell. It may not contain catalog, wizard, booking, directory, gallery or admin screens.
3. **Blocked until sign-off:** SDW-21 to SDW-25.
4. **Change control:** after sign-off, a change to an approved flow goes back to the designer as a prototype change
   before code changes.

## Alternatives considered

- Strict gate for everything, scaffold included: simpler to state but idles the build for the whole review window.
- No gate: faster first screens, but the rework risk lands on the critical path of Sprints 3 to 5.

## Consequences

- Positive: review latency no longer blocks foundational work; rework risk on screens is minimized.
- Negative: tokens in the scaffold may need adjusting if the approved prototype changes the palette or type scale.
  Mitigation: tokens live in one file and are the only design decisions the scaffold makes.
