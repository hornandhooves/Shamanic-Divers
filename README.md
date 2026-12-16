# Shamanic Divers

Booking and operations platform for Shamanic Divers (Tulum, Riviera Maya and Cozumel). Sprint 1 is backend only:
database, curated data ingestion and CI. There is no UI yet; a prototype must be approved before any UI work.

Project rules (stack, certification gating, guide assignment, languages) live in [`CLAUDE.md`](CLAUDE.md).

## Layout

| Path                    | Purpose                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `supabase/migrations/`  | Schema, RLS, certification gating, guide assignment, provenance and publish gate        |
| `supabase/tests/`       | SQL rule tests (`001_schema_rules.test.sql`) and a Supabase stand-in for plain Postgres |
| `data/`                 | Curated catalog and guides (YAML). See [`data/README.md`](data/README.md)               |
| `src/ingest/`           | zod normalizer and idempotent loader (`pnpm ingest`)                                    |
| `src/types/database.ts` | Database types (`pnpm types:gen`, checked in CI)                                        |
| `docs/adr/`             | Architecture decision records                                                           |

## Setup

Requirements: Node 22, pnpm (version pinned in `package.json`), and for database tests Postgres 16+ or Docker.

```bash
pnpm install
cp .env.example .env.local   # then set DATABASE_URL (server-side only, never commit)
pnpm typecheck && pnpm lint && pnpm test
pnpm ingest --validate-only  # check the YAML without a database
pnpm ingest:dry              # full load inside a transaction that is rolled back
pnpm ingest                  # load the catalog
```

## Tests

- `scripts/test-sql.sh` rebuilds a throwaway database named `sd_test` from the stand-in plus all migrations, then
  runs the SQL rule tests. Set `PGHOST`, `PGPORT`, `PGUSER` and `PGPASSWORD`.
- `pnpm test` runs unit tests; integration tests run only when `TEST_DATABASE_URL` is set.

Both the SQL script and the integration tests wipe catalog tables. Run them only against a local or CI database,
never against the hosted Supabase project.

## Database environments

- **Dev project (hosted Supabase):** migrations were applied through the Supabase connector, so its migration
  history uses its own timestamps instead of the file names. Before using `supabase db push` against it, run
  `supabase migration repair` to align the history with `supabase/migrations/`.
- **Local / CI:** SQL and ingestion tests run on plain Postgres with `supabase/tests/support/supabase_stub.sql`.
  The full local Supabase stack (`supabase start`, needs Docker) is verified: all migrations apply on Postgres 17.
  After any migration change run `pnpm types:gen` and commit `src/types/database.ts`; CI (`types-drift`) fails
  if it is stale.
- Never commit `.env*` files, database passwords or service keys.

## Data rules in one minute

- Every catalog row has a `verification_status`: `brochure`, `researched` or `client_verified`. Only the first and
  last may be published; the database enforces it.
- `researched` rows carry `validation_notes` and appear in the admin-only `pending_validation` view.
- Prices come only from Shamanic Divers. The 24 guides in `data/guides.yaml` are fake placeholders: replace them
  before launch.
- Decisions are recorded in [`docs/adr/`](docs/adr/).

## Delivery

Sprint branches, one PR per Jira ticket group, CI must be green before merge (typecheck, lint, prettier, data
validation, SQL tests, TypeScript tests). Jira project: SDW.
