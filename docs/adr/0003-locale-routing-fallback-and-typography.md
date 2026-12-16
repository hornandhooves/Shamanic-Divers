# ADR 0003: Locale routing, fallback and typography

- Status: Accepted (2026-12-16, Delivery Manager)
- Date: 2026-12-16
- Related: SDW-20, SDW-17

## Context

The portal UI ships in five languages (`en`, `es`, `fr`, `de`, `ru`). Dive briefings and guide assignment use only
`en` and `es`, so the UI language and the briefing language are separate concepts. Catalog text from the database is
JSONB with an `en` key plus the other locales. CLAUDE.md allows "Plus Jakarta Sans or Inter" as the typeface.

## Decision

1. **Routing:** `next-intl` with a locale prefix on every route (`/en/...`, `/es/...`). Middleware redirects `/` to
   the best locale from `Accept-Language`, defaulting to `en`.
2. **Static copy:** one JSON dictionary per locale in `messages/`. CI fails when a key in `en` is missing from any
   other locale, or when a locale has keys that `en` lacks.
3. **Database content:** read `text[locale]` and fall back to `text.en`. `en` is guaranteed by the schema.
4. **Briefing language is not the UI language.** It is a booking field limited to `en | es`.
5. **Typeface: Inter** (variable, self-hosted through `@fontsource-variable/inter`). Plus Jakarta Sans ships only
   `cyrillic-ext`, `latin`, `latin-ext` and `vietnamese`, so basic Cyrillic (all of everyday Russian) would fall
   back to a system font. Inter covers Latin, Latin Extended and Cyrillic. Self-hosting avoids a build-time
   dependency on Google Fonts.

## Alternatives considered

- Plus Jakarta Sans for Latin plus a Cyrillic fallback font: two typefaces in one UI, inconsistent rendering in `ru`.
- Domain-based locales (`example.es`): more infrastructure and SEO setup for no Sprint 2 benefit.
- Cookie-only locale without a URL prefix: breaks shareable links and per-locale SEO.

## Consequences

- Positive: shareable, indexable per-locale URLs; one typeface for all five languages; translation gaps caught in CI.
- Negative: Inter is a more neutral face than Plus Jakarta Sans, so brand character must come from color, imagery
  and layout. The design prototype must be confirmed with Inter.
- Machine-drafted fr/de/ru strings still need human review before launch.
