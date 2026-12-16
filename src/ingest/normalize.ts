import type { AddOnFile, FeeFile, GuideFile, PackageFile, SiteFile } from "./schema.js";

export interface SourceBundle {
  sites: SiteFile[];
  packages: PackageFile[];
  addOns: AddOnFile[];
  fees: FeeFile[];
  guides: GuideFile[];
}

/** Rows shaped exactly like the database columns the loader writes. */
export interface SiteRow {
  slug: string;
  name: string;
  zone: string;
  site_type: string;
  min_cert_rank: number;
  max_depth_m: number | null;
  summary: object;
  description: object | null;
  highlights: string[];
  requires_buoyancy_check: boolean;
  buoyancy_notice: object | null;
  sort_order: number;
  verification_status: string;
  source_urls: string[];
  validation_notes: string | null;
  is_published: boolean;
}

export interface PackageRow {
  slug: string;
  name: object;
  description: object | null;
  kind: string;
  zone: string;
  tank_count: number;
  min_cert_rank: number;
  price_cents: number;
  sort_order: number;
  verification_status: string;
  source_urls: string[];
  validation_notes: string | null;
  is_published: boolean;
  /** Ordered site slugs. */
  sites: string[];
}

export interface AddOnRow {
  code: string;
  name: object;
  description: object | null;
  price_cents: number;
  requires_filming_notice: boolean;
}

export interface FeeRow {
  code: string;
  name: object;
  description: object | null;
  zone: string | null;
  amount_cents: number;
  basis: string;
  included_in_package: boolean | null;
  verification_status: string;
  source_urls: string[];
  validation_notes: string | null;
  is_published: boolean;
}

export interface GuideRow {
  slug: string;
  display_name: string;
  title: string;
  bio: object | null;
  languages: string[];
  zones: string[];
  max_cert_rank: number;
  is_cave_certified: boolean;
  assignment_weight: number;
  is_active: boolean;
  is_placeholder: boolean;
}

export interface NormalizedData {
  sites: SiteRow[];
  packages: PackageRow[];
  addOns: AddOnRow[];
  fees: FeeRow[];
  guides: GuideRow[];
  /** Non-fatal adjustments the normalizer made (e.g. a package floor raised to its hardest site). */
  warnings: string[];
}

export class NormalizationError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Normalization failed with ${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
    this.name = "NormalizationError";
  }
}

const PUBLISHABLE = new Set(["brochure", "client_verified"]);
const centavos = (mxn: number): number => Math.round(mxn * 100);

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const v of values) (seen.has(v) ? dup : seen).add(v);
  return [...dup];
}

/** Publish gate shared by every entity: mirrors the database checks so bad data fails before the DB. */
function checkPublishGate(
  label: string,
  r: { verification_status: string; publish: boolean; validation_notes?: string | undefined },
  problems: string[],
): void {
  if (r.publish && !PUBLISHABLE.has(r.verification_status)) {
    problems.push(
      `${label}: cannot be published while verification_status is "${r.verification_status}"`,
    );
  }
  if (r.verification_status === "researched" && !r.validation_notes) {
    problems.push(
      `${label}: researched records must say what stakeholders need to validate (validation_notes)`,
    );
  }
}

/**
 * Validates cross-record rules and converts source files into database rows.
 * Pure and deterministic: no I/O, so it is cheap to test and safe to run in CI.
 * Rule: when sources conflict, the more cautious value wins (higher rank, deeper depth).
 */
export function normalize(bundle: SourceBundle): NormalizedData {
  const problems: string[] = [];
  const warnings: string[] = [];

  for (const [what, keys] of [
    ["site slug", bundle.sites.map((s) => s.slug)],
    ["package slug", bundle.packages.map((p) => p.slug)],
    ["add-on code", bundle.addOns.map((a) => a.code)],
    ["fee code", bundle.fees.map((f) => f.code)],
    ["guide slug", bundle.guides.map((g) => g.slug)],
  ] as const) {
    for (const d of duplicates([...keys])) problems.push(`duplicate ${what}: ${d}`);
  }

  const sitesBySlug = new Map(bundle.sites.map((s) => [s.slug, s]));

  const sites: SiteRow[] = bundle.sites.map((s) => {
    const label = `site ${s.slug}`;
    checkPublishGate(label, s, problems);
    if (s.site_type === "cenote_cave" && s.min_cert_rank !== 3) {
      problems.push(`${label}: a full cave site requires min_cert_rank 3`);
    }
    if (s.requires_buoyancy_check && !s.buoyancy_notice) {
      problems.push(`${label}: a buoyancy-flagged site needs a buoyancy_notice`);
    }
    return {
      slug: s.slug,
      name: s.name,
      zone: s.zone,
      site_type: s.site_type,
      min_cert_rank: s.min_cert_rank,
      max_depth_m: s.max_depth_m ?? null,
      summary: s.summary,
      description: s.description ?? null,
      highlights: s.highlights,
      requires_buoyancy_check: s.requires_buoyancy_check,
      buoyancy_notice: s.buoyancy_notice ?? null,
      sort_order: s.sort_order,
      verification_status: s.verification_status,
      source_urls: s.source_urls,
      validation_notes: s.validation_notes ?? null,
      is_published: s.publish,
    };
  });

  const packages: PackageRow[] = bundle.packages.map((p) => {
    const label = `package ${p.slug}`;
    checkPublishGate(label, p, problems);

    const pkgSites = p.sites.map((slug) => {
      const site = sitesBySlug.get(slug);
      if (!site) problems.push(`${label}: unknown site "${slug}"`);
      return site;
    });
    const known = pkgSites.filter((s): s is SiteFile => s !== undefined);

    for (const s of known) {
      if (s.zone !== p.zone)
        problems.push(`${label}: site ${s.slug} is in ${s.zone}, package is in ${p.zone}`);
      if (p.publish && !s.publish)
        problems.push(`${label}: published package includes unpublished site ${s.slug}`);
      if (p.kind === "first_dive" && s.min_cert_rank > 0) {
        problems.push(
          `${label}: first-dive packages cannot include ${s.slug} (rank ${s.min_cert_rank})`,
        );
      }
    }
    if (known.length > p.tank_count) {
      problems.push(`${label}: ${known.length} sites do not fit in ${p.tank_count} tank(s)`);
    }

    const kindFloor = p.kind === "first_dive" ? 0 : 1;
    const hardest = Math.max(0, ...known.map((s) => s.min_cert_rank));
    const floor = Math.max(p.min_cert_rank, kindFloor, hardest);
    if (floor !== p.min_cert_rank) {
      warnings.push(
        `${label}: min_cert_rank raised ${p.min_cert_rank} -> ${floor} (hardest site / kind minimum)`,
      );
    }

    return {
      slug: p.slug,
      name: p.name,
      description: p.description ?? null,
      kind: p.kind,
      zone: p.zone,
      tank_count: p.tank_count,
      min_cert_rank: floor,
      price_cents: centavos(p.price_mxn),
      sort_order: p.sort_order,
      verification_status: p.verification_status,
      source_urls: p.source_urls,
      validation_notes: p.validation_notes ?? null,
      is_published: p.publish,
      sites: p.sites,
    };
  });

  const addOns: AddOnRow[] = bundle.addOns.map((a) => ({
    code: a.code,
    name: a.name,
    description: a.description ?? null,
    price_cents: centavos(a.price_mxn),
    requires_filming_notice: a.requires_filming_notice,
  }));

  const fees: FeeRow[] = bundle.fees.map((f) => {
    const label = `fee ${f.code}`;
    checkPublishGate(label, f, problems);
    if (f.publish && f.included_in_package === undefined) {
      problems.push(`${label}: cannot be published while included_in_package is undecided`);
    }
    return {
      code: f.code,
      name: f.name,
      description: f.description ?? null,
      zone: f.zone ?? null,
      amount_cents: centavos(f.amount_mxn),
      basis: f.basis,
      included_in_package: f.included_in_package ?? null,
      verification_status: f.verification_status,
      source_urls: f.source_urls,
      validation_notes: f.validation_notes ?? null,
      is_published: f.publish,
    };
  });

  const guides: GuideRow[] = bundle.guides.map((g) => ({
    slug: g.slug,
    display_name: g.display_name,
    title: g.title,
    bio: g.bio ?? null,
    languages: g.languages,
    zones: g.zones,
    max_cert_rank: g.max_cert_rank,
    is_cave_certified: g.is_cave_certified,
    assignment_weight: g.assignment_weight,
    is_active: g.is_active,
    is_placeholder: g.is_placeholder,
  }));
  for (const g of bundle.guides) {
    if (g.is_cave_certified && g.max_cert_rank < 1) {
      warnings.push(
        `guide ${g.slug}: cave certified but max_cert_rank 0, so never eligible for cavern sites`,
      );
    }
  }
  warnings.push(...coverageWarnings(bundle, packages));

  if (problems.length > 0) throw new NormalizationError(problems);
  return { sites, packages, addOns, fees, guides, warnings };
}

/**
 * A booking that no active guide can take is a silent operational failure, so check coverage up front:
 * every published package needs at least one eligible guide per briefing language.
 * Mirrors the database hard rules (zone, max_cert_rank, cave certification, language).
 */
function coverageWarnings(bundle: SourceBundle, packages: PackageRow[]): string[] {
  const out: string[] = [];
  const siteBySlug = new Map(bundle.sites.map((s) => [s.slug, s]));
  const active = bundle.guides.filter((g) => g.is_active);
  for (const p of packages.filter((x) => x.is_published)) {
    const needsCave = p.sites.some((slug) => {
      const t = siteBySlug.get(slug)?.site_type;
      return t === "cenote_cavern" || t === "cenote_cave" || t === "cenote_deep";
    });
    for (const lang of ["en", "es"] as const) {
      const ok = active.some(
        (g) =>
          g.zones.includes(p.zone as GuideFile["zones"][number]) &&
          g.max_cert_rank >= p.min_cert_rank &&
          (!needsCave || g.is_cave_certified) &&
          g.languages.includes(lang),
      );
      if (!ok) out.push(`package ${p.slug}: no active guide can take a ${lang} briefing`);
    }
  }
  return out;
}
