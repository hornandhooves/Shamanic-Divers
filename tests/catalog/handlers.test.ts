import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/public", () => ({ createPublicSupabase: () => ({ rpc }) }));

import {
  listPackagesHandler,
  listSitesHandler,
  listZonesHandler,
  packageDetailHandler,
  siteDetailHandler,
  sitePackagesHandler,
} from "../../src/lib/catalog/handlers";

const pkg = (slug: string, min: number, locked: boolean) => ({
  id: `id-${slug}`,
  slug,
  name: { en: slug.toUpperCase(), es: `${slug}-es` },
  description: null,
  kind: "certified_dive",
  zone: "tulum",
  pickup_time: "08:30:00",
  pickup_notes: null,
  tank_count: 2,
  price_cents: 300000,
  currency: "MXN",
  min_cert_rank: min,
  locked,
  is_delicate: false,
  no_filming: true,
  requires_cave_guide: true,
  site_slugs: ["carwash"],
  sort_order: 1,
});

const site = (slug: string, min: number, locked: boolean) => ({
  id: `id-${slug}`,
  slug,
  name: slug,
  zone: "tulum",
  site_type: "cenote_cavern",
  min_cert_rank: min,
  locked,
  max_depth_m: null,
  summary: { en: "short", es: "corto" },
  description: { en: "long" },
  highlights: ["halocline"],
  is_delicate: true,
  buoyancy_notice: { en: "Buoyancy must be demonstrated" },
  no_filming: true,
  requires_cave_guide: true,
  sort_order: 1,
});

const get = (path: string) => new Request(`http://localhost/api/v1/catalog${path}`);

beforeEach(() => {
  rpc.mockReset();
});

describe("GET /packages", () => {
  it("returns locked items with their required level (Cert 1 at Carwash)", async () => {
    rpc.mockResolvedValue({
      data: [pkg("casa-carwash", 1, false), pkg("angelita-carwash", 2, true)],
      error: null,
    });
    const res = await listPackagesHandler(get("/packages?cert=1&site=carwash"));
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("catalog_packages", { p_cert: 1, p_site_slug: "carwash" });
    const body = await res.json();
    expect(body.cert).toBe(1);
    expect(
      body.items.map((i: { slug: string; locked: boolean; min_cert_rank: number }) => [
        i.slug,
        i.locked,
        i.min_cert_rank,
      ]),
    ).toEqual([
      ["casa-carwash", false, 1],
      ["angelita-carwash", true, 2],
    ]);
  });

  it("calls the database without a cert when none is given", async () => {
    rpc.mockResolvedValue({ data: [pkg("a", 0, false)], error: null });
    const res = await listPackagesHandler(get("/packages"));
    expect(rpc).toHaveBeenCalledWith("catalog_packages", {});
    expect((await res.json()).cert).toBeNull();
  });

  it.each(["cert=7", "cert=-1", "cert=abc", "cert=", "cert=1&cert=2", "locale=it"])(
    "returns 400 and never queries the database for %s",
    async (qs) => {
      const res = await listPackagesHandler(get(`/packages?${qs}`));
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("BAD_REQUEST");
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("resolves text in the requested locale with English fallback", async () => {
    rpc.mockResolvedValue({ data: [pkg("a", 0, false)], error: null });
    const es = await (await listPackagesHandler(get("/packages?locale=es"))).json();
    expect(es.items[0].name).toBe("a-es");
    const ru = await (await listPackagesHandler(get("/packages?locale=ru"))).json();
    expect(ru.items[0].name).toBe("A");
  });

  it("is cacheable for successful reads and not for errors", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect((await listPackagesHandler(get("/packages"))).headers.get("cache-control")).toContain(
      "s-maxage",
    );
    expect((await listPackagesHandler(get("/packages?cert=9"))).headers.get("cache-control")).toBe(
      "no-store",
    );
  });

  it("maps a database invalid-parameter error to 400", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "22023", message: "cert must be between 0 and 3" },
    });
    expect((await listPackagesHandler(get("/packages?cert=1"))).status).toBe(400);
  });

  it("hides database details on unexpected errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({
      data: null,
      error: { code: "XX000", message: "secret relation public.guides" },
    });
    const res = await listPackagesHandler(get("/packages?cert=1"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
    spy.mockRestore();
  });
});

describe("GET /packages/[slug]", () => {
  it("returns one package", async () => {
    rpc.mockResolvedValue({ data: [pkg("angelita-carwash", 2, true)], error: null });
    const res = await packageDetailHandler(
      get("/packages/angelita-carwash?cert=1"),
      "angelita-carwash",
    );
    expect(rpc).toHaveBeenCalledWith("catalog_packages", {
      p_cert: 1,
      p_package_slug: "angelita-carwash",
    });
    expect((await res.json()).item).toMatchObject({ locked: true, min_cert_rank: 2 });
  });

  it("returns 404 for an unknown or unpublished package", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect((await packageDetailHandler(get("/packages/nope"), "nope")).status).toBe(404);
  });

  it("returns 400 for a malformed slug without querying", async () => {
    expect((await packageDetailHandler(get("/packages/x"), "Bad Slug!")).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("GET /sites", () => {
  it("returns sites with flags, localized notice and nullable depth", async () => {
    rpc.mockResolvedValue({ data: [site("dreamgate", 2, true)], error: null });
    const res = await listSitesHandler(get("/sites?cert=1&locale=es"));
    expect(rpc).toHaveBeenCalledWith("catalog_sites", { p_cert: 1 });
    const [item] = (await res.json()).items;
    expect(item).toMatchObject({
      locked: true,
      is_delicate: true,
      no_filming: true,
      max_depth_m: null,
      summary: "corto",
      description: "long",
      buoyancy_notice: "Buoyancy must be demonstrated",
    });
  });

  it("returns 404 for an unknown site", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect((await siteDetailHandler(get("/sites/nope"), "nope")).status).toBe(404);
  });
});

describe("GET /sites/[slug]/packages", () => {
  it("returns the packages for a public site", async () => {
    rpc.mockImplementation(async (fn: string) =>
      fn === "catalog_sites"
        ? { data: [site("carwash", 1, false)], error: null }
        : { data: [pkg("casa-carwash", 1, false), pkg("angelita-carwash", 2, true)], error: null },
    );
    const res = await sitePackagesHandler(get("/sites/carwash/packages?cert=1"), "carwash");
    expect(res.status).toBe(200);
    expect((await res.json()).items).toHaveLength(2);
  });

  it("returns 404 when the site is not public", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect((await sitePackagesHandler(get("/sites/draft/packages"), "draft")).status).toBe(404);
  });
});

describe("zones", () => {
  it("passes the zone filter to the database and echoes it", async () => {
    rpc.mockResolvedValue({ data: [pkg("a", 0, false)], error: null });
    const res = await listPackagesHandler(get("/packages?zone=tulum"));
    expect(rpc).toHaveBeenCalledWith("catalog_packages", { p_zone: "tulum" });
    expect((await res.json()).zone).toBe("tulum");
    await listSitesHandler(get("/sites?zone=tulum&cert=1"));
    expect(rpc).toHaveBeenCalledWith("catalog_sites", { p_cert: 1, p_zone: "tulum" });
  });

  it("returns pickup as HH:MM", async () => {
    rpc.mockResolvedValue({ data: [pkg("a", 0, false)], error: null });
    const [item] = (await (await listPackagesHandler(get("/packages"))).json()).items;
    expect(item).toMatchObject({ zone: "tulum", pickup_time: "08:30", pickup_notes: null });
  });

  it.each(["zone=Bad", "zone=", "zone=1abc", "zone=a-b", "zone=a%20b"])(
    "rejects a malformed zone (%s) with INVALID_ZONE and no database call",
    async (qs) => {
      const res = await listPackagesHandler(get(`/packages?${qs}`));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toEqual({ code: "INVALID_ZONE", message: "Unknown zone." });
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("answers an unknown or unpublished zone exactly like a malformed one", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "22023", hint: "INVALID_ZONE", message: "unknown zone" },
    });
    const dbRes = await listSitesHandler(get("/sites?zone=cozumel"));
    const formatRes = await listSitesHandler(get("/sites?zone=Bad"));
    expect(dbRes.status).toBe(400);
    expect(await dbRes.json()).toEqual(await formatRes.json());
  });

  it("keeps other invalid-parameter errors as BAD_REQUEST", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "cert must be 0 to 3" } });
    const res = await listPackagesHandler(get("/packages?cert=1"));
    expect((await res.json()).error.code).toBe("BAD_REQUEST");
  });

  it("rejects a repeated zone parameter", async () => {
    const res = await listPackagesHandler(get("/packages?zone=tulum&zone=cozumel"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("BAD_REQUEST");
  });

  it("lists published zones localized, with pickup as HH:MM and numeric counts", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          code: "tulum",
          name: { en: "Tulum", es: "Tulum ES" },
          default_pickup_time: "08:30:00",
          pickup_notes: { en: "Meet at the shop" },
          sort_order: 10,
          site_count: 9,
          package_count: "19",
        },
        {
          code: "playa",
          name: { en: "Playa" },
          default_pickup_time: null,
          pickup_notes: null,
          sort_order: 20,
          site_count: 0,
          package_count: 0,
        },
      ],
      error: null,
    });
    const res = await listZonesHandler(get("/zones?locale=es"));
    expect(rpc).toHaveBeenCalledWith("catalog_zones");
    expect(res.headers.get("cache-control")).toContain("s-maxage");
    expect((await res.json()).items).toEqual([
      {
        code: "tulum",
        name: "Tulum ES",
        default_pickup_time: "08:30",
        pickup_notes: "Meet at the shop",
        site_count: 9,
        package_count: 19,
      },
      {
        code: "playa",
        name: "Playa",
        default_pickup_time: null,
        pickup_notes: null,
        site_count: 0,
        package_count: 0,
      },
    ]);
  });

  it("returns a generic 500 when listing zones fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "secret" } });
    const res = await listZonesHandler(get("/zones"));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
    spy.mockRestore();
  });
});
