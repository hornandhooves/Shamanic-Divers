# Curated data

Source of truth for the catalog seed. Edit these files, open a PR, then run `pnpm ingest` (see below).

| Path | Content |
| --- | --- |
| `sites/*.yaml` | One dive site per file |
| `packages.yaml` | Tour packages (price in whole MXN; the loader stores centavos) |
| `add-ons.yaml` | Dive Computer and GoPro |
| `fees.yaml` | Mandatory per-zone fees (Cozumel marine park placeholder) |

## Rules

- `verification_status`: `brochure` (authored by Shamanic Divers), `researched` (drafted from public sources) or
  `client_verified` (confirmed by the client). Only `brochure` and `client_verified` rows may set `publish: true`.
- `researched` rows must carry `validation_notes` saying what stakeholders have to confirm. They load unpublished and
  appear in the admin `pending_validation` view.
- Prices come only from Shamanic Divers, never from public sources.
- Write our own descriptions. Do not copy text from other sites; list what informed a record in `source_urls`.
- When sources conflict, take the more cautious value (higher `min_cert_rank`, deeper depth) and note the conflict.
- A package's `min_cert_rank` is raised to its hardest site automatically.

## Commands

```bash
pnpm ingest --validate-only   # schema and cross-file checks only, no database
pnpm ingest:dry               # runs every statement in a transaction, then rolls back
pnpm ingest                   # loads (needs DATABASE_URL, see .env.example)
```

Loading is one transaction, idempotent, and never overwrites `verification_status`, `is_published` or a fee's
`included_in_package` after the first insert. Rows already `client_verified` are skipped entirely and listed in the
report, so a stakeholder's confirmation always wins over the files.
