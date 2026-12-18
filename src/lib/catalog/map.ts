import type { Locale } from "@/i18n/routing";
import { pickLocalized } from "@/lib/i18n/localized";
import type { PackageItem, PackageRow, SiteItem, SiteRow, ZoneItem, ZoneRow } from "./types";

const orNull = (text: string): string | null => (text === "" ? null : text);

/** Postgres returns time as HH:MM:SS; the API exposes HH:MM. The generated type does not carry nullability. */
const toHourMinute = (time: string | null): string | null => (time ? time.slice(0, 5) : null);

const pickupNotesOf = (row: { pickup_notes: unknown }, locale: Locale): string =>
  pickLocalized(row.pickup_notes as Parameters<typeof pickLocalized>[0], locale);

export function mapPackage(row: PackageRow, locale: Locale): PackageItem {
  return {
    id: row.id,
    slug: row.slug,
    name: pickLocalized(row.name, locale),
    description: orNull(pickLocalized(row.description, locale)),
    kind: row.kind,
    zone: row.zone,
    pickup_time: toHourMinute(row.pickup_time as string | null),
    pickup_notes: orNull(pickupNotesOf(row, locale)),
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

export function mapZone(row: ZoneRow, locale: Locale): ZoneItem {
  return {
    code: row.code,
    name: pickLocalized(row.name, locale),
    default_pickup_time: toHourMinute(row.default_pickup_time as string | null),
    pickup_notes: orNull(pickupNotesOf(row, locale)),
    site_count: Number(row.site_count),
    package_count: Number(row.package_count),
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
