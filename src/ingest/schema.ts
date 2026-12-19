import { z } from "zod";

import { HIGHLIGHT_CODES } from "../lib/content/highlights.js";

/**
 * Zones are data (the `zones` table, ADR 0006), so files only need a well-formed code. The loader checks that
 * every referenced zone exists. Site types and statuses mirror the Postgres enums in supabase/migrations.
 */
export const ZoneCode = z.string().regex(/^[a-z][a-z0-9_]*$/, "zone must be a lowercase code");
export const SITE_TYPES = [
  "cenote_open",
  "cenote_cavern",
  "cenote_cave",
  "cenote_deep",
  "ocean_reef",
  "ocean_wall",
  "ocean_drift",
  "ocean_wreck",
] as const;
export const VERIFICATION_STATUSES = ["brochure", "researched", "client_verified"] as const;
export const PACKAGE_KINDS = ["first_dive", "certified_dive"] as const;
export const FEE_BASES = ["per_diver", "per_diver_per_day", "per_booking"] as const;

export type SiteType = (typeof SITE_TYPES)[number];
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/** UI has 5 locales; `en` is mandatory and is the fallback. */
export const LocalizedText = z
  .object({
    en: z.string().min(1),
    es: z.string().min(1).optional(),
    fr: z.string().min(1).optional(),
    de: z.string().min(1).optional(),
    ru: z.string().min(1).optional(),
  })
  .strict();
export type LocalizedText = z.infer<typeof LocalizedText>;

const Slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "slug must be kebab-case");
const Code = z.string().regex(/^[a-z0-9_]+$/, "code must be snake_case");
const CertRank = z.number().int().min(0).max(3);
const Url = z.string().url();

/** Fields shared by every record that can be published. */
const Provenance = {
  verification_status: z.enum(VERIFICATION_STATUSES),
  /** Whether the loader should publish this row when it first inserts it. */
  publish: z.boolean().default(false),
  source_urls: z.array(Url).default([]),
  validation_notes: z.string().min(1).optional(),
};

export const SiteFile = z
  .object({
    slug: Slug,
    name: z.string().min(1),
    zone: ZoneCode,
    site_type: z.enum(SITE_TYPES),
    min_cert_rank: CertRank,
    max_depth_m: z.number().positive().max(999.9).optional(),
    summary: LocalizedText,
    description: LocalizedText.optional(),
    highlights: z.array(z.enum(HIGHLIGHT_CODES)).default([]),
    requires_buoyancy_check: z.boolean().default(false),
    buoyancy_notice: LocalizedText.optional(),
    sort_order: z.number().int().default(0),
    ...Provenance,
  })
  .strict();
export type SiteFile = z.infer<typeof SiteFile>;

export const PackageFile = z
  .object({
    slug: Slug,
    name: LocalizedText,
    description: LocalizedText.optional(),
    kind: z.enum(PACKAGE_KINDS),
    zone: ZoneCode,
    tank_count: z.number().int().min(1).max(3),
    /** Declared floor; the normalizer raises it to the hardest site and the kind minimum. */
    min_cert_rank: CertRank.default(0),
    price_mxn: z.number().int().nonnegative(),
    sites: z.array(Slug).min(1),
    sort_order: z.number().int().default(0),
    ...Provenance,
  })
  .strict();
export type PackageFile = z.infer<typeof PackageFile>;
export const PackagesFile = z.object({ packages: z.array(PackageFile).min(1) }).strict();

export const AddOnFile = z
  .object({
    code: Code,
    name: LocalizedText,
    description: LocalizedText.optional(),
    price_mxn: z.number().int().nonnegative(),
    requires_filming_notice: z.boolean().default(false),
  })
  .strict();
export type AddOnFile = z.infer<typeof AddOnFile>;
export const AddOnsFile = z.object({ add_ons: z.array(AddOnFile).min(1) }).strict();

export const FeeFile = z
  .object({
    code: Code,
    name: LocalizedText,
    description: LocalizedText.optional(),
    zone: ZoneCode.optional(),
    amount_mxn: z.number().nonnegative(),
    basis: z.enum(FEE_BASES),
    /** Omit while the client has not decided. */
    included_in_package: z.boolean().optional(),
    ...Provenance,
  })
  .strict();
export type FeeFile = z.infer<typeof FeeFile>;
export const FeesFile = z.object({ fees: z.array(FeeFile).min(1) }).strict();

export const BRIEFING_LANGUAGES = ["en", "es"] as const;

/** Guides speak only the two briefing languages; the UI locales do not apply here. */
export const GuideFile = z
  .object({
    slug: Slug,
    display_name: z.string().min(1),
    title: z.string().min(1).default("PADI Divemaster"),
    bio: LocalizedText.optional(),
    languages: z.array(z.enum(BRIEFING_LANGUAGES)).min(1).max(2),
    zones: z.array(ZoneCode).min(1),
    max_cert_rank: CertRank,
    is_cave_certified: z.boolean().default(false),
    assignment_weight: z.number().int().min(1).default(1),
    is_active: z.boolean().default(true),
    /** Fake guides for development and UAT: hidden from the public directory. */
    is_placeholder: z.boolean(),
  })
  .strict();
export type GuideFile = z.infer<typeof GuideFile>;
export const GuidesFile = z.object({ guides: z.array(GuideFile).min(1) }).strict();
