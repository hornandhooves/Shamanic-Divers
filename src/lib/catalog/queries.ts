import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/routing";
import type { Database } from "@/types/database";
import type { CertRank } from "@/lib/safety/gating";
import { mapPackage, mapSite, mapZone } from "./map";
import type { PackageItem, SiteItem, ZoneItem } from "./types";

type Client = SupabaseClient<Database>;

type Filters = {
  cert: CertRank | null;
  locale: Locale;
};

/** Packages with `locked` computed by the database. Locked items come last. Optional site or package filter. */
export async function listPackages(
  client: Client,
  {
    cert,
    locale,
    siteSlug,
    packageSlug,
    zone,
  }: Filters & { siteSlug?: string; packageSlug?: string; zone?: string },
): Promise<PackageItem[]> {
  const { data, error } = await client.rpc("catalog_packages", {
    ...(cert !== null ? { p_cert: cert } : {}),
    ...(siteSlug !== undefined ? { p_site_slug: siteSlug } : {}),
    ...(packageSlug !== undefined ? { p_package_slug: packageSlug } : {}),
    ...(zone !== undefined ? { p_zone: zone } : {}),
  });
  if (error) throw error;
  return (data ?? []).map((row) => mapPackage(row, locale));
}

export async function listSites(
  client: Client,
  { cert, locale, siteSlug, zone }: Filters & { siteSlug?: string; zone?: string },
): Promise<SiteItem[]> {
  const { data, error } = await client.rpc("catalog_sites", {
    ...(cert !== null ? { p_cert: cert } : {}),
    ...(siteSlug !== undefined ? { p_site_slug: siteSlug } : {}),
    ...(zone !== undefined ? { p_zone: zone } : {}),
  });
  if (error) throw error;
  return (data ?? []).map((row) => mapSite(row, locale));
}

/** Published zones, in display order. Which zones exist is data: nothing here is hard-coded. */
export async function listZones(
  client: Client,
  { locale }: { locale: Locale },
): Promise<ZoneItem[]> {
  const { data, error } = await client.rpc("catalog_zones");
  if (error) throw error;
  return (data ?? []).map((row) => mapZone(row, locale));
}
