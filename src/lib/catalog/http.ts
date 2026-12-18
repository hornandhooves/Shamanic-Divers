import { NextResponse } from "next/server";
import { z } from "zod";
import { LOCALES, DEFAULT_LOCALE, type Locale } from "@/i18n/routing";
import { CertRankSchema, CertTooLowError, type CertRank } from "@/lib/safety/gating";

const SlugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "invalid slug");

const QuerySchema = z.object({
  cert: CertRankSchema.optional(),
  locale: z.enum(LOCALES).optional(),
  site: SlugSchema.optional(),
});

export type CatalogQuery = { cert: CertRank | null; locale: Locale; site: string | undefined };

export type ParsedQuery = { ok: true; query: CatalogQuery } | { ok: false; message: string };

/** Parses `cert`, `locale` and `site`. Duplicated or invalid values are rejected; unknown params are ignored. */
export function parseCatalogQuery(params: URLSearchParams): ParsedQuery {
  const seen = new Set<string>();
  const raw: Record<string, string> = {};
  for (const [key, value] of params) {
    if (!["cert", "locale", "site"].includes(key)) continue;
    if (seen.has(key)) return { ok: false, message: `Parameter "${key}" must appear only once.` };
    seen.add(key);
    raw[key] = value;
  }
  const parsed = QuerySchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      message: `${issue?.path.join(".") ?? "query"}: ${issue?.message ?? "invalid"}`,
    };
  }
  return {
    ok: true,
    query: {
      cert: parsed.data.cert ?? null,
      locale: parsed.data.locale ?? DEFAULT_LOCALE,
      site: parsed.data.site,
    },
  };
}

export function parseSlug(value: string): string | null {
  const parsed = SlugSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const PUBLIC_CACHE = "public, s-maxage=60, stale-while-revalidate=300";

export function ok(body: unknown): NextResponse {
  return NextResponse.json(body, { headers: { "Cache-Control": PUBLIC_CACHE } });
}

export function fail(status: number, code: string, message: string): NextResponse {
  return NextResponse.json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export const badRequest = (message: string): NextResponse => fail(400, "BAD_REQUEST", message);
export const notFound = (message: string): NextResponse => fail(404, "NOT_FOUND", message);

/** Maps thrown errors to responses without leaking database details. */
export function fromError(error: unknown): NextResponse {
  if (error instanceof CertTooLowError) return fail(error.status, error.code, error.message);
  if (typeof error === "object" && error !== null && "code" in error && error.code === "22023") {
    return badRequest("Invalid parameter.");
  }
  console.error("catalog request failed", error);
  return fail(500, "INTERNAL", "Something went wrong.");
}
