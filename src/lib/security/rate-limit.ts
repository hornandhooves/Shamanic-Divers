import { NextResponse } from "next/server";

/**
 * Fixed-window rate limiting behind a small store interface (ADR 0007).
 * The in-memory store is a soft limit for local development and tests. Production uses the Upstash
 * Redis REST store, which is shared across serverless instances. If the store fails, requests are
 * allowed (fail open): a limiter outage must never block a customer from booking.
 */

export interface RateLimitStore {
  /** Counts one hit for `key` inside a window of `windowSec` seconds. */
  hit(key: string, windowSec: number): Promise<{ count: number; resetSec: number }>;
}

export type RateLimitRule = {
  /** Short name of the limited surface, part of the key (for example "catalog"). */
  name: string;
  limit: number;
  windowSec: number;
};

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly windows = new Map<string, { count: number; expiresAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  hit(key: string, windowSec: number): Promise<{ count: number; resetSec: number }> {
    const now = this.now();
    // Keep memory bounded: drop expired windows once the map grows.
    if (this.windows.size > 10_000) {
      for (const [k, w] of this.windows) if (w.expiresAt <= now) this.windows.delete(k);
    }
    const current = this.windows.get(key);
    const window =
      current && current.expiresAt > now
        ? current
        : { count: 0, expiresAt: now + windowSec * 1000 };
    window.count += 1;
    this.windows.set(key, window);
    return Promise.resolve({
      count: window.count,
      resetSec: Math.max(1, Math.ceil((window.expiresAt - now) / 1000)),
    });
  }
}

/** Upstash Redis over its REST pipeline API: INCR, then EXPIRE ... NX, then TTL, in one request. */
export class UpstashRateLimitStore implements RateLimitStore {
  constructor(
    private readonly url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async hit(key: string, windowSec: number): Promise<{ count: number; resetSec: number }> {
    const response = await this.fetchImpl(`${this.url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, String(windowSec), "NX"],
        ["TTL", key],
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) throw new Error(`Upstash responded ${response.status}`);
    const results = (await response.json()) as { result?: unknown; error?: string }[];
    const count = results[0]?.result;
    const ttl = results[2]?.result;
    if (typeof count !== "number") throw new Error("Unexpected Upstash response");
    return { count, resetSec: typeof ttl === "number" && ttl > 0 ? ttl : windowSec };
  }
}

let defaultStore: RateLimitStore | undefined;

/** Upstash when both variables are set, otherwise the in-memory store. */
export function getRateLimitStore(env: NodeJS.ProcessEnv = process.env): RateLimitStore {
  if (defaultStore) return defaultStore;
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  defaultStore = url && token ? new UpstashRateLimitStore(url, token) : new MemoryRateLimitStore();
  return defaultStore;
}

/** Test hook: forget the cached store. */
export function resetRateLimitStore(): void {
  defaultStore = undefined;
}

/**
 * Client address from the platform proxy. Only headers set by the hosting proxy are trusted:
 * a client-supplied X-Forwarded-For is spoofable unless the proxy overwrites it (see ADR 0007).
 */
export function clientIp(request: Request): string {
  const trusted = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip");
  if (trusted) return trusted.split(",")[0]?.trim() || "unknown";
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSec: number };

export async function checkRateLimit(
  request: Request,
  rule: RateLimitRule,
  store: RateLimitStore = getRateLimitStore(),
): Promise<RateLimitDecision> {
  try {
    const { count, resetSec } = await store.hit(
      `rl:${rule.name}:${clientIp(request)}`,
      rule.windowSec,
    );
    return count > rule.limit ? { allowed: false, retryAfterSec: resetSec } : { allowed: true };
  } catch (error) {
    console.error(
      JSON.stringify({ event: "rate_limit_store_error", rule: rule.name, error: String(error) }),
    );
    return { allowed: true };
  }
}

export function tooManyRequests(retryAfterSec: number): NextResponse {
  return NextResponse.json(
    { error: { code: "RATE_LIMITED", message: "Too many requests. Try again shortly." } },
    { status: 429, headers: { "Retry-After": String(retryAfterSec), "Cache-Control": "no-store" } },
  );
}

/** Runs `run` unless the caller is over the limit. */
export async function withRateLimit(
  request: Request,
  rule: RateLimitRule,
  run: () => Promise<NextResponse>,
  store?: RateLimitStore,
): Promise<NextResponse> {
  const decision = await checkRateLimit(request, rule, store);
  if (!decision.allowed) {
    console.warn(JSON.stringify({ event: "rate_limited", rule: rule.name, ip: clientIp(request) }));
    return tooManyRequests(decision.retryAfterSec);
  }
  return run();
}
