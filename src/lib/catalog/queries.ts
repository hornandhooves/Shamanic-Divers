import type { SupabaseClient } from "@supabase/supabase-js";
import type { Locale } from "@/i18n/routing";
import type { Database } from "@/types/database";
import type { CertRank } from "@/lib/safety/gating";
import { mapPackage, mapSite } from "./map";
import type { PackageItem, SiteItem } from "./types";

type Client = SupabaseClient<Database>;

type Filters = {
  cert: CertRank | null;
  locale: Locale;
};

/** Packages with `locked` computed by the database. Locked items come last. Optional site or package filter. */
export async function listPackages(
  client: Client,
  { cert, locale, siteSlug, packageSlug }: Filters & { siteSlug?: string; packageSlug?: string },
): Promise<PackageItem[]> {
  const { data, error } = await client.rpc("catalog_packages", {
    ...(cert !== null ? { p_cert: cert } : {}),
    ...(siteSlug !== undefined ? { p_site_slug: siteSlug } : {}),
    ...(packageSlug !== undefined ? { p_package_slug: packageSlug } : {}),
  });
  if (error) throw error;
  return (data ?? []).map((row) => mapPackage(row, locale));
}

export async function listSites(
  client: Client,
  { cert, locale, siteSlug }: Filters & { siteSlug?: string },
): Promise<SiteItem[]> {
  const { data, error } = await client.rpc("catalog_sites", {
    ...(cert !== null ? { p_cert: cert } : {}),
    ...(siteSlug !== undefined ? { p_site_slug: siteSlug } : {}),
  });
  if (error) throw error;
  return (data ?? []).map((row) => mapSite(row, locale));
}
