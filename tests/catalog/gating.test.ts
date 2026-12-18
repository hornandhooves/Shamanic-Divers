import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { parseCatalogQuery } from "../../src/lib/catalog/http";
import {
  assertGroupCanBook,
  CertTooLowError,
  parseCertParam,
  splitByLock,
} from "../../src/lib/safety/gating";
import type { Database } from "../../src/types/database";

type Client = SupabaseClient<Database>;

const fakeClient = (result: { data: unknown; error: unknown }) => {
  const rpc = vi.fn().mockResolvedValue(result);
  return { client: { rpc } as unknown as Client, rpc };
};

describe("parseCertParam", () => {
  it("treats an absent parameter as no diver context", () => {
    expect(parseCertParam(null)).toEqual({ ok: true, cert: null });
  });

  it.each(["0", "1", "2", "3"])("accepts %s", (raw) => {
    expect(parseCertParam(raw)).toEqual({ ok: true, cert: Number(raw) });
  });

  it.each(["7", "-1", "abc", "", " 1", "1 ", "1.0", "01", "4", "NaN", "1e0"])(
    "rejects %j",
    (raw) => {
      expect(parseCertParam(raw)).toEqual({ ok: false });
    },
  );
});

describe("parseCatalogQuery", () => {
  const parse = (qs: string) => parseCatalogQuery(new URLSearchParams(qs));

  it("applies defaults", () => {
    expect(parse("")).toEqual({ ok: true, query: { cert: null, locale: "en", site: undefined } });
  });

  it("parses cert, locale, site and zone", () => {
    expect(parse("cert=1&locale=ru&site=carwash&zone=riviera_maya")).toEqual({
      ok: true,
      query: { cert: 1, locale: "ru", site: "carwash", zone: "riviera_maya" },
    });
  });

  it.each(["cert=7", "cert=-1", "cert=abc", "cert=", "locale=it", "site=Not%20A%20Slug", "site="])(
    "rejects %s",
    (qs) => {
      expect(parse(qs).ok).toBe(false);
    },
  );

  it("rejects a repeated parameter instead of picking one", () => {
    expect(parse("cert=1&cert=2").ok).toBe(false);
  });

  it("ignores unknown parameters", () => {
    expect(parse("utm_source=x").ok).toBe(true);
  });
});

describe("splitByLock", () => {
  it("separates locked from available and keeps order", () => {
    const items = [
      { id: "a", locked: false },
      { id: "b", locked: true },
      { id: "c", locked: false },
    ];
    expect(splitByLock(items)).toEqual({
      available: [items[0], items[2]],
      locked: [items[1]],
    });
  });
});

describe("assertGroupCanBook", () => {
  it("passes the whole group to the database and resolves when allowed", async () => {
    const { client, rpc } = fakeClient({ data: true, error: null });
    await expect(assertGroupCanBook(client, "pkg-1", [2, 3])).resolves.toBeUndefined();
    expect(rpc).toHaveBeenCalledWith("can_book_group", {
      p_package_id: "pkg-1",
      p_cert_ranks: [2, 3],
    });
  });

  it("throws CERT_TOO_LOW (403) when the database says no", async () => {
    const { client } = fakeClient({ data: false, error: null });
    const error = await assertGroupCanBook(client, "pkg-1", [1, 2]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CertTooLowError);
    expect(error).toMatchObject({ code: "CERT_TOO_LOW", status: 403, packageId: "pkg-1" });
  });

  it("fails closed when the answer is missing or not exactly true", async () => {
    for (const data of [null, undefined, "true", 1]) {
      const { client } = fakeClient({ data, error: null });
      await expect(assertGroupCanBook(client, "pkg-1", [3])).rejects.toBeInstanceOf(
        CertTooLowError,
      );
    }
  });

  it("propagates database errors instead of allowing the booking", async () => {
    const boom = { code: "XX000", message: "db down" };
    const { client } = fakeClient({ data: null, error: boom });
    await expect(assertGroupCanBook(client, "pkg-1", [3])).rejects.toBe(boom);
  });
});
