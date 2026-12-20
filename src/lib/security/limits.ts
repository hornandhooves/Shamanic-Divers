import type { NextResponse } from "next/server";
import { withRateLimit, type RateLimitRule } from "./rate-limit";

/** Public catalog: generous, because tourists share hotel Wi-Fi addresses. Cached responses rarely reach this. */
export const CATALOG_LIMIT: RateLimitRule = { name: "catalog", limit: 120, windowSec: 60 };

export const limitCatalog = (request: Request, run: () => Promise<NextResponse>) =>
  withRateLimit(request, CATALOG_LIMIT, run);
