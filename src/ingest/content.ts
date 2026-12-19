import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import { z } from "zod";
import type { NormalizedData } from "./normalize.js";

/** UI locales. Kept in sync with src/i18n/routing.ts by tests/ingest/content.test.ts. */
export const CONTENT_LOCALES = ["en", "es", "fr", "de", "ru"] as const;
export type ContentLocale = (typeof CONTENT_LOCALES)[number];
export const REVIEWED_LOCALES = CONTENT_LOCALES.filter((l) => l !== "en");

type Localized = Partial<Record<ContentLocale, string>>;

/** One translatable record: its stable key and the localized fields a visitor can see. */
export interface LocalizedRecord {
  key: string;
  fields: Record<string, Localized>;
}

/**
 * Every localized text a visitor sees for published content. Sites need summary and description, plus the
 * buoyancy notice when flagged. Packages need a name (and description when present). Add-ons are always public.
 */
export function publishedRecords(data: NormalizedData): LocalizedRecord[] {
  const out: LocalizedRecord[] = [];
  for (const s of data.sites.filter((x) => x.is_published)) {
    const fields: Record<string, Localized> = { summary: s.summary as Localized };
    if (s.description) fields.description = s.description as Localized;
    else fields.description = {};
    if (s.requires_buoyancy_check) fields.buoyancy_notice = (s.buoyancy_notice ?? {}) as Localized;
    out.push({ key: `site:${s.slug}`, fields });
  }
  for (const p of data.packages.filter((x) => x.is_published)) {
    const fields: Record<string, Localized> = { name: p.name as Localized };
    if (p.description) fields.description = p.description as Localized;
    out.push({ key: `package:${p.slug}`, fields });
  }
  for (const a of data.addOns) {
    const fields: Record<string, Localized> = { name: a.name as Localized };
    if (a.description) fields.description = a.description as Localized;
    out.push({ key: `add_on:${a.code}`, fields });
  }
  return out;
}

/** Problems for published content that lacks any of the 5 locales. */
export function localeGaps(data: NormalizedData): string[] {
  const problems: string[] = [];
  for (const r of publishedRecords(data)) {
    for (const [field, text] of Object.entries(r.fields)) {
      const missing = CONTENT_LOCALES.filter((l) => !text[l]?.trim());
      if (missing.length > 0) problems.push(`${r.key}.${field}: missing ${missing.join(", ")}`);
    }
  }
  return problems;
}

/** Hash of one locale's text for a record, so any edit after a sign-off invalidates that sign-off. */
export function contentHash(record: LocalizedRecord, locale: ContentLocale): string {
  const payload = Object.keys(record.fields)
    .sort()
    .map((f) => [f, record.fields[f]?.[locale] ?? ""]);
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 16);
}

export const ReviewFile = z
  .object({
    reviews: z
      .array(
        z
          .object({
            key: z.string().min(1),
            locale: z.enum(REVIEWED_LOCALES as [ContentLocale, ...ContentLocale[]]),
            reviewer: z.string().min(1),
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            hash: z.string().regex(/^[0-9a-f]{16}$/),
          })
          .strict(),
      )
      .default([]),
  })
  .strict();
export type ReviewFile = z.infer<typeof ReviewFile>;

export function readReviews(dataDir: string): ReviewFile {
  const raw = readFileSync(join(dataDir, "content-reviews.yaml"), "utf8");
  return ReviewFile.parse(parse(raw) ?? {});
}

export interface ReviewReport {
  /** Pending (record, locale) pairs, grouped for printing. */
  pending: Record<string, string[]>;
  /** Sign-offs whose text changed since they were given. */
  stale: string[];
  totals: { records: number; signedOff: number; required: number };
}

/** Which non-English locales still lack a current native-speaker sign-off. */
export function reviewReport(data: NormalizedData, file: ReviewFile): ReviewReport {
  const records = publishedRecords(data);
  const byKey = new Map(file.reviews.map((r) => [`${r.key}|${r.locale}`, r]));
  const pending: Record<string, string[]> = {};
  const stale: string[] = [];
  let signedOff = 0;
  for (const r of records) {
    for (const locale of REVIEWED_LOCALES) {
      const given = byKey.get(`${r.key}|${locale}`);
      if (given && given.hash === contentHash(r, locale)) {
        signedOff += 1;
        continue;
      }
      if (given)
        stale.push(`${r.key} (${locale}): text changed after sign-off by ${given.reviewer}`);
      (pending[locale] ??= []).push(r.key);
    }
  }
  return {
    pending,
    stale,
    totals: {
      records: records.length,
      signedOff,
      required: records.length * REVIEWED_LOCALES.length,
    },
  };
}

/** Sign-off entries for every record whose text in `locale` has no current sign-off yet. */
export function newSignOffs(
  data: NormalizedData,
  file: ReviewFile,
  locale: ContentLocale,
  reviewer: string,
  date: string,
): ReviewFile["reviews"] {
  if (locale === "en")
    throw new Error("English is the source text and needs no native-speaker sign-off");
  const current = new Set(
    file.reviews.filter((r) => r.locale === locale).map((r) => `${r.key}|${r.hash}`),
  );
  return publishedRecords(data)
    .map((r) => ({
      key: r.key,
      locale: locale as (typeof REVIEWED_LOCALES)[number],
      reviewer,
      date,
      hash: contentHash(r, locale),
    }))
    .filter((e) => !current.has(`${e.key}|${e.hash}`));
}

const REVIEWS_HEADER =
  "# Native-speaker sign-offs for localized content (SDW-28).\n" +
  '# Add entries with: pnpm ingest --sign-off=<locale> --reviewer="Name" after the text was reviewed.\n' +
  "# `hash` fingerprints that locale's text; any later edit makes the sign-off stale.\n";

/** Merge new sign-offs into the file, replacing stale entries for the same record and locale. */
export function writeReviews(
  dataDir: string,
  file: ReviewFile,
  added: ReviewFile["reviews"],
): void {
  const replaced = new Set(added.map((a) => `${a.key}|${a.locale}`));
  const reviews = [
    ...file.reviews.filter((r) => !replaced.has(`${r.key}|${r.locale}`)),
    ...added,
  ].sort((a, b) => a.key.localeCompare(b.key) || a.locale.localeCompare(b.locale));
  writeFileSync(
    join(dataDir, "content-reviews.yaml"),
    REVIEWS_HEADER + stringify({ reviews }),
    "utf8",
  );
}
