import type { Client } from "pg";
import type { GuideRow, NormalizedData, PackageRow } from "./normalize.js";

export interface TableReport {
  inserted: number;
  updated: number;
  unchanged: number;
}

export interface LoadReport {
  dive_sites: TableReport;
  add_ons: TableReport;
  fees: TableReport;
  packages: TableReport;
  guides: TableReport;
  /** Package-site links inserted or reordered (removals are not counted). */
  package_sites_changed: number;
  /** Guide-zone links inserted or removed. */
  guide_zones_changed: number;
  /** Rows the client already verified: the loader never overwrites them. */
  protected: string[];
  dryRun: boolean;
}

interface Column {
  name: string;
  /** Postgres type used to cast the bound parameter. */
  type: string;
  kind?: "json";
}

interface TableSpec {
  table: string;
  key: string;
  /** Written on insert and on conflict. */
  content: Column[];
  /** Written on insert only: never touched afterwards, so stakeholder decisions survive re-runs. */
  insertOnly: Column[];
  /** Tables that carry verification_status: rows already client_verified are protected. */
  hasVerification: boolean;
}

const SITE_SPEC: TableSpec = {
  table: "dive_sites",
  key: "slug",
  hasVerification: true,
  content: [
    { name: "name", type: "text" },
    { name: "zone", type: "text" },
    { name: "site_type", type: "public.dive_site_type" },
    { name: "min_cert_rank", type: "smallint" },
    { name: "max_depth_m", type: "numeric" },
    { name: "summary", type: "jsonb", kind: "json" },
    { name: "description", type: "jsonb", kind: "json" },
    { name: "highlights", type: "text[]" },
    { name: "requires_buoyancy_check", type: "boolean" },
    { name: "buoyancy_notice", type: "jsonb", kind: "json" },
    { name: "sort_order", type: "integer" },
    { name: "source_urls", type: "text[]" },
    { name: "validation_notes", type: "text" },
  ],
  insertOnly: [
    { name: "verification_status", type: "public.verification_status" },
    { name: "is_published", type: "boolean" },
  ],
};

const PACKAGE_SPEC: TableSpec = {
  table: "packages",
  key: "slug",
  hasVerification: true,
  content: [
    { name: "name", type: "jsonb", kind: "json" },
    { name: "description", type: "jsonb", kind: "json" },
    { name: "kind", type: "public.package_kind" },
    { name: "zone", type: "text" },
    { name: "tank_count", type: "smallint" },
    { name: "min_cert_rank", type: "smallint" },
    { name: "price_cents", type: "integer" },
    { name: "sort_order", type: "integer" },
    { name: "source_urls", type: "text[]" },
    { name: "validation_notes", type: "text" },
  ],
  insertOnly: [
    { name: "verification_status", type: "public.verification_status" },
    { name: "is_published", type: "boolean" },
  ],
};

const ADD_ON_SPEC: TableSpec = {
  table: "add_ons",
  key: "code",
  hasVerification: false,
  content: [
    { name: "name", type: "jsonb", kind: "json" },
    { name: "description", type: "jsonb", kind: "json" },
    { name: "price_cents", type: "integer" },
    { name: "requires_filming_notice", type: "boolean" },
  ],
  insertOnly: [],
};

const FEE_SPEC: TableSpec = {
  table: "fees",
  key: "code",
  hasVerification: true,
  content: [
    { name: "name", type: "jsonb", kind: "json" },
    { name: "description", type: "jsonb", kind: "json" },
    { name: "zone", type: "text" },
    { name: "amount_cents", type: "integer" },
    { name: "basis", type: "text" },
    { name: "source_urls", type: "text[]" },
    { name: "validation_notes", type: "text" },
  ],
  // included_in_package is a client decision: seed it once, never overwrite it.
  insertOnly: [
    { name: "included_in_package", type: "boolean" },
    { name: "verification_status", type: "public.verification_status" },
    { name: "is_published", type: "boolean" },
  ],
};

const GUIDE_SPEC: TableSpec = {
  table: "guides",
  key: "slug",
  hasVerification: false,
  content: [
    { name: "display_name", type: "text" },
    { name: "title", type: "text" },
    { name: "bio", type: "jsonb", kind: "json" },
    { name: "languages", type: "public.briefing_language[]" },
    { name: "max_cert_rank", type: "smallint" },
    { name: "is_cave_certified", type: "boolean" },
    { name: "assignment_weight", type: "smallint" },
  ],
  // Activation and the placeholder flag are operational decisions (admin onboarding replaces placeholders),
  // and the round-robin counters are owned by the database: the loader never rewrites any of them.
  insertOnly: [
    { name: "is_active", type: "boolean" },
    { name: "is_placeholder", type: "boolean" },
  ],
};

const emptyReport = (): TableReport => ({ inserted: 0, updated: 0, unchanged: 0 });

function bind(col: Column, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  return col.kind === "json" ? JSON.stringify(value) : value;
}

/** Idempotent upsert: unchanged rows are not rewritten, so updated_at only moves on real changes. */
async function upsert(
  client: Client,
  spec: TableSpec,
  rows: object[],
  protectedKeys: string[],
): Promise<TableReport> {
  const report = emptyReport();
  if (rows.length === 0) return report;

  const all = [{ name: spec.key, type: "text" }, ...spec.content, ...spec.insertOnly];
  const placeholders = all.map((c, i) => `$${i + 1}::${c.type}`).join(", ");
  const setList = spec.content.map((c) => `${c.name} = excluded.${c.name}`).join(", ");
  const target = spec.content.map((c) => `${spec.table}.${c.name}`).join(", ");
  const incoming = spec.content.map((c) => `excluded.${c.name}`).join(", ");
  const sql = `
    insert into public.${spec.table} (${all.map((c) => c.name).join(", ")})
    values (${placeholders})
    on conflict (${spec.key}) do update set ${setList}
    where (${target}) is distinct from (${incoming})
    returning (xmax = 0) as inserted`;

  for (const row of rows) {
    const record = row as Record<string, unknown>;
    if (protectedKeys.includes(String(record[spec.key]))) continue;
    const params = all.map((c) => bind(c, record[c.name]));
    const res = await client.query<{ inserted: boolean }>(sql, params);
    const first = res.rows[0];
    if (!first) report.unchanged += 1;
    else if (first.inserted) report.inserted += 1;
    else report.updated += 1;
  }
  return report;
}

async function verifiedKeys(
  client: Client,
  spec: Pick<TableSpec, "table" | "key" | "hasVerification">,
  keys: string[],
): Promise<string[]> {
  if (!spec.hasVerification || keys.length === 0) return [];
  const res = await client.query<{ k: string }>(
    `select ${spec.key} as k from public.${spec.table}
     where verification_status = 'client_verified' and ${spec.key} = any($1::text[])`,
    [keys],
  );
  return res.rows.map((r) => r.k);
}

/** Fails with a readable message when files reference a zone that is not in the `zones` table. */
async function assertZonesExist(client: Client, data: NormalizedData): Promise<void> {
  const used = new Set<string>([
    ...data.sites.map((s) => s.zone),
    ...data.packages.map((p) => p.zone),
    ...data.fees.flatMap((f) => (f.zone ? [f.zone] : [])),
    ...data.guides.flatMap((g) => g.zones),
  ]);
  if (used.size === 0) return;
  const res = await client.query<{ code: string }>(
    "select code from public.zones where code = any($1::text[])",
    [[...used]],
  );
  const known = new Set(res.rows.map((r) => r.code));
  const missing = [...used].filter((code) => !known.has(code)).sort();
  if (missing.length > 0)
    throw new Error(
      `unknown zone(s): ${missing.join(", ")}. Add the zone to the zones table before loading content for it.`,
    );
}

/** Makes guide_zones match the file: inserts missing links and removes links the file no longer lists. */
async function syncGuideZones(client: Client, guide: GuideRow): Promise<number> {
  const removed = await client.query(
    `delete from public.guide_zones gz using public.guides g
     where g.id = gz.guide_id and g.slug = $1 and gz.zone_code <> all($2::text[])`,
    [guide.slug, guide.zones],
  );
  const added = await client.query(
    `insert into public.guide_zones (guide_id, zone_code)
     select g.id, z from public.guides g, unnest($2::text[]) as z
     where g.slug = $1
     on conflict do nothing`,
    [guide.slug, guide.zones],
  );
  return (removed.rowCount ?? 0) + (added.rowCount ?? 0);
}

async function syncPackageSites(client: Client, pkg: PackageRow): Promise<number> {
  const found = await client.query<{ id: string }>(
    "select id from public.packages where slug = $1",
    [pkg.slug],
  );
  const packageId = found.rows[0]?.id;
  if (!packageId) throw new Error(`package ${pkg.slug} missing after upsert`);

  const known = await client.query<{ slug: string }>(
    "select slug from public.dive_sites where slug = any($1::text[])",
    [pkg.sites],
  );
  const missing = pkg.sites.filter((slug) => !known.rows.some((r) => r.slug === slug));
  if (missing.length > 0)
    throw new Error(`package ${pkg.slug} references unknown site(s): ${missing.join(", ")}`);

  await client.query(
    `delete from public.package_sites ps using public.dive_sites s
     where ps.package_id = $1 and s.id = ps.site_id and s.slug <> all($2::text[])`,
    [packageId, pkg.sites],
  );
  let changed = 0;
  for (const [i, siteSlug] of pkg.sites.entries()) {
    const res = await client.query(
      `insert into public.package_sites (package_id, site_id, dive_order)
       select $1, s.id, $3 from public.dive_sites s where s.slug = $2
       on conflict (package_id, site_id) do update set dive_order = excluded.dive_order
       where public.package_sites.dive_order is distinct from excluded.dive_order
       returning 1`,
      [packageId, siteSlug, i + 1],
    );
    changed += res.rowCount ?? 0;
  }
  return changed;
}

/**
 * Loads normalized data in ONE transaction (all or nothing). With `dryRun` the transaction is rolled
 * back after running every statement, so constraints and triggers are still exercised.
 * Rows already `client_verified` are skipped entirely: the client's decision wins over the files.
 */
export async function loadData(
  client: Client,
  data: NormalizedData,
  options: { dryRun?: boolean } = {},
): Promise<LoadReport> {
  const dryRun = options.dryRun ?? false;
  const report: LoadReport = {
    dive_sites: emptyReport(),
    add_ons: emptyReport(),
    fees: emptyReport(),
    packages: emptyReport(),
    guides: emptyReport(),
    package_sites_changed: 0,
    guide_zones_changed: 0,
    protected: [],
    dryRun,
  };

  await client.query("begin");
  try {
    const protSites = await verifiedKeys(
      client,
      SITE_SPEC,
      data.sites.map((s) => s.slug),
    );
    const protPackages = await verifiedKeys(
      client,
      PACKAGE_SPEC,
      data.packages.map((p) => p.slug),
    );
    const protFees = await verifiedKeys(
      client,
      FEE_SPEC,
      data.fees.map((f) => f.code),
    );
    report.protected = [
      ...protSites.map((k) => `dive_sites:${k}`),
      ...protPackages.map((k) => `packages:${k}`),
      ...protFees.map((k) => `fees:${k}`),
    ];

    await assertZonesExist(client, data);
    report.dive_sites = await upsert(client, SITE_SPEC, data.sites, protSites);
    report.guides = await upsert(client, GUIDE_SPEC, data.guides, []);
    for (const guide of data.guides)
      report.guide_zones_changed += await syncGuideZones(client, guide);
    report.add_ons = await upsert(client, ADD_ON_SPEC, data.addOns, []);
    report.fees = await upsert(client, FEE_SPEC, data.fees, protFees);
    report.packages = await upsert(client, PACKAGE_SPEC, data.packages, protPackages);
    for (const pkg of data.packages) {
      if (!protPackages.includes(pkg.slug))
        report.package_sites_changed += await syncPackageSites(client, pkg);
    }
    await client.query(dryRun ? "rollback" : "commit");
  } catch (err) {
    await client.query("rollback");
    throw err;
  }
  return report;
}
