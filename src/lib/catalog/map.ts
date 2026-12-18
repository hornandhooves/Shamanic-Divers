import type { Locale } from "@/i18n/routing";
import { pickLocalized } from "@/lib/i18n/localized";
import type { PackageItem, PackageRow, SiteItem, SiteRow } from "./types";

const orNull = (text: string): string | null => (text === "" ? null : text);

export function mapPackage(row: PackageRow, locale: Locale): PackageItem {
  return {
    id: row.id,
    slug: row.slug,
    name: pickLocalized(row.name, locale),
    description: orNull(pickLocalized(row.description, locale)),
    kind: row.kind,
    zone: row.zone,
    tank_count: row.tank_count,
    price_cents: row.price_cents,
    currency: row.currency,
    min_cert_rank: row.min_cert_rank,
    locked: row.locked,
    is_delicate: row.is_delicate,
    no_filming: row.no_filming,
    requires_cave_guide: row.requires_cave_guide,
    site_slugs: row.site_slugs,
  };
}

export function mapSite(row: SiteRow, locale: Locale): SiteItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    zone: row.zone,
    site_type: row.site_type,
    min_cert_rank: row.min_cert_rank,
    locked: row.locked,
    // The database column is nullable; generated function types do not carry that.
    max_depth_m: (row.max_depth_m as number | null) ?? null,
    summary: pickLocalized(row.summary, locale),
    description: orNull(pickLocalized(row.description, locale)),
    highlights: row.highlights,
    is_delicate: row.is_delicate,
    buoyancy_notice: orNull(pickLocalized(row.buoyancy_notice, locale)),
    no_filming: row.no_filming,
    requires_cave_guide: row.requires_cave_guide,
  };
}
