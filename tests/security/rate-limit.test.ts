import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MemoryRateLimitStore,
  UpstashRateLimitStore,
  checkRateLimit,
  clientIp,
  getRateLimitStore,
  resetRateLimitStore,
  withRateLimit,
  type RateLimitStore,
} from "@/lib/security/rate-limit";
import { NextResponse } from "next/server";

const rule = { name: "test", limit: 3, windowSec: 60 };
const req = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/v1/catalog/sites", { headers });

afterEach(() => resetRateLimitStore());

describe("clientIp", () => {
  it("prefers the platform header over a client-supplied forwarded list", () => {
    expect(
      clientIp(req({ "x-vercel-forwarded-for": "1.1.1.1", "x-forwarded-for": "9.9.9.9" })),
    ).toBe("1.1.1.1");
  });
  it("falls back to the first forwarded address, then unknown", () => {
    expect(clientIp(req({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" }))).toBe("2.2.2.2");
    expect(clientIp(req())).toBe("unknown");
  });
});

describe("checkRateLimit with the memory store", () => {
  it("allows up to the limit, then blocks with a retry time", async () => {
    const store = new MemoryRateLimitStore();
    const r = req({ "x-real-ip": "4.4.4.4" });
    for (let i = 0; i < 3; i++) expect((await checkRateLimit(r, rule, store)).allowed).toBe(true);
    const blocked = await checkRateLimit(r, rule, store);
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it("counts each address separately", async () => {
    const store = new MemoryRateLimitStore();
    for (let i = 0; i < 4; i++) await checkRateLimit(req({ "x-real-ip": "5.5.5.5" }), rule, store);
    expect((await checkRateLimit(req({ "x-real-ip": "6.6.6.6" }), rule, store)).allowed).toBe(true);
  });

  it("resets after the window", async () => {
    let now = 1_000_000;
    const store = new MemoryRateLimitStore(() => now);
    const r = req({ "x-real-ip": "7.7.7.7" });
    for (let i = 0; i < 4; i++) await checkRateLimit(r, rule, store);
    expect((await checkRateLimit(r, rule, store)).allowed).toBe(false);
    now += 61_000;
    expect((await checkRateLimit(r, rule, store)).allowed).toBe(true);
  });

  it("fails open when the store throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken: RateLimitStore = { hit: () => Promise.reject(new Error("down")) };
    expect((await checkRateLimit(req(), rule, broken)).allowed).toBe(true);
  });
});

describe("withRateLimit", () => {
  it("returns 429 with Retry-After and the standard error shape, without running the handler", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const store = new MemoryRateLimitStore();
    const run = vi.fn(() => Promise.resolve(NextResponse.json({ ok: true })));
    const r = req({ "x-real-ip": "8.8.8.8" });
    for (let i = 0; i < 3; i++) await withRateLimit(r, rule, run, store);
    const blocked = await withRateLimit(r, rule, run, store);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(blocked.headers.get("Cache-Control")).toBe("no-store");
    expect(await blocked.json()).toEqual({
      error: { code: "RATE_LIMITED", message: "Too many requests. Try again shortly." },
    });
    expect(run).toHaveBeenCalledTimes(3);
  });
});

describe("UpstashRateLimitStore", () => {
  it("sends INCR, EXPIRE NX and TTL in one pipeline request", async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify([{ result: 2 }, { result: 1 }, { result: 41 }]), {
          status: 200,
        }),
      ),
    );
    const store = new UpstashRateLimitStore(
      "https://example.upstash.io/",
      "token",
      fetchMock as unknown as typeof fetch,
    );
    expect(await store.hit("rl:a", 60)).toEqual({ count: 2, resetSec: 41 });
    const call = (fetchMock.mock.calls as unknown as [string, RequestInit][])[0];
    expect(call?.[0]).toBe("https://example.upstash.io/pipeline");
    expect(JSON.parse(String(call?.[1].body))).toEqual([
      ["INCR", "rl:a"],
      ["EXPIRE", "rl:a", "60", "NX"],
      ["TTL", "rl:a"],
    ]);
  });

  it("throws on an error response so the caller can fail open", async () => {
    const store = new UpstashRateLimitStore("https://x.upstash.io", "t", (() =>
      Promise.resolve(new Response("nope", { status: 500 }))) as unknown as typeof fetch);
    await expect(store.hit("k", 60)).rejects.toThrow();
  });
});

describe("getRateLimitStore", () => {
  it("uses Upstash only when both variables are set", () => {
    expect(getRateLimitStore({} as NodeJS.ProcessEnv)).toBeInstanceOf(MemoryRateLimitStore);
    resetRateLimitStore();
    expect(
      getRateLimitStore({
        UPSTASH_REDIS_REST_URL: "https://x",
        UPSTASH_REDIS_REST_TOKEN: "t",
      } as unknown as NodeJS.ProcessEnv),
    ).toBeInstanceOf(UpstashRateLimitStore);
  });
});
