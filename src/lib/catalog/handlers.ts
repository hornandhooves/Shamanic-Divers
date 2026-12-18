import type { NextResponse } from "next/server";
import { createPublicSupabase } from "@/lib/supabase/public";
import {
  badRequest,
  fromError,
  notFound,
  ok,
  parseCatalogQuery,
  parseSlug,
  rejected,
} from "./http";
import { listPackages, listSites, listZones } from "./queries";

/**
 * Request handlers for the public catalog API (/api/v1/catalog). Route files only forward to these.
 * `cert` is optional: without it nothing is locked. With it, every item carries `min_cert_rank` and
 * `locked`, and locked items are returned after unlocked ones. The rule itself lives in the database.
 */

export async function listPackagesHandler(request: Request): Promise<NextResponse> {
  const parsed = parseCatalogQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return rejected(parsed);
  const { cert, locale, site, zone } = parsed.query;
  try {
    const items = await listPackages(createPublicSupabase(), {
      cert,
      locale,
      ...(site !== undefined ? { siteSlug: site } : {}),
      ...(zone !== undefined ? { zone } : {}),
    });
    return ok({ cert, locale, zone: zone ?? null, items });
  } catch (error) {
    return fromError(error);
  }
}

export async function packageDetailHandler(
  request: Request,
  rawSlug: string,
): Promise<NextResponse> {
  const slug = parseSlug(rawSlug);
  if (slug === null) return badRequest("Invalid slug.");
  const parsed = parseCatalogQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return rejected(parsed);
  const { cert, locale } = parsed.query;
  try {
    const [item] = await listPackages(createPublicSupabase(), { cert, locale, packageSlug: slug });
    return item ? ok({ cert, locale, item }) : notFound("Package not found.");
  } catch (error) {
    return fromError(error);
  }
}

export async function listSitesHandler(request: Request): Promise<NextResponse> {
  const parsed = parseCatalogQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return rejected(parsed);
  const { cert, locale, zone } = parsed.query;
  try {
    const items = await listSites(createPublicSupabase(), {
      cert,
      locale,
      ...(zone !== undefined ? { zone } : {}),
    });
    return ok({ cert, locale, zone: zone ?? null, items });
  } catch (error) {
    return fromError(error);
  }
}

export async function siteDetailHandler(request: Request, rawSlug: string): Promise<NextResponse> {
  const slug = parseSlug(rawSlug);
  if (slug === null) return badRequest("Invalid slug.");
  const parsed = parseCatalogQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return rejected(parsed);
  const { cert, locale } = parsed.query;
  try {
    const [item] = await listSites(createPublicSupabase(), { cert, locale, siteSlug: slug });
    return item ? ok({ cert, locale, item }) : notFound("Site not found.");
  } catch (error) {
    return fromError(error);
  }
}

/** Packages that include a given site (404 if the site is not public). */
export async function sitePackagesHandler(
  request: Request,
  rawSlug: string,
): Promise<NextResponse> {
  const slug = parseSlug(rawSlug);
  if (slug === null) return badRequest("Invalid slug.");
  const parsed = parseCatalogQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return rejected(parsed);
  const { cert, locale, zone } = parsed.query;
  try {
    const client = createPublicSupabase();
    const [site] = await listSites(client, { cert, locale, siteSlug: slug });
    if (!site) return notFound("Site not found.");
    const items = await listPackages(client, {
      cert,
      locale,
      siteSlug: slug,
      ...(zone !== undefined ? { zone } : {}),
    });
    return ok({ cert, locale, site: site.slug, items });
  } catch (error) {
    return fromError(error);
  }
}

/** Published zones: the data behind the zone switcher. Adding an area needs no code change. */
export async function listZonesHandler(request: Request): Promise<NextResponse> {
  const parsed = parseCatalogQuery(new URL(request.url).searchParams);
  if (!parsed.ok) return rejected(parsed);
  const { locale } = parsed.query;
  try {
    const items = await listZones(createPublicSupabase(), { locale });
    return ok({ locale, items });
  } catch (error) {
    return fromError(error);
  }
}
