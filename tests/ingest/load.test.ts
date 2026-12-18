import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadData } from "../../src/ingest/load.js";
import { normalize, type NormalizedData } from "../../src/ingest/normalize.js";
import { readSources } from "../../src/ingest/read.js";

/**
 * Integration test against a real Postgres that has the migrations applied (stub or Supabase local).
 * Skipped unless TEST_DATABASE_URL is set. It truncates the catalog tables, so never point it at real data.
 */
const url = process.env["TEST_DATABASE_URL"];
const dataDir = new URL("../../data", import.meta.url).pathname;

describe.skipIf(!url)("loader (integration)", () => {
  const client = new Client({ connectionString: url });
  let data: NormalizedData;

  const count = async (sql: string): Promise<number> =>
    Number((await client.query<{ n: string }>(sql)).rows[0]?.n);

  beforeAll(async () => {
    data = normalize(readSources(dataDir));
    await client.connect();
    await client.query(
      "truncate public.package_sites, public.packages, public.dive_sites, public.fees, public.add_ons, public.guides cascade",
    );
  });
  afterAll(() => client.end());

  it("dry run writes nothing but still exercises every constraint", async () => {
    const report = await loadData(client, data, { dryRun: true });
    expect(report.dive_sites.inserted).toBe(20);
    expect(await count("select count(*) n from public.dive_sites")).toBe(0);
  });

  it("first load inserts everything and publishes only brochure data", async () => {
    const report = await loadData(client, data);
    expect(report).toMatchObject({
      dive_sites: { inserted: 20, updated: 0, unchanged: 0 },
      packages: { inserted: 19 },
      add_ons: { inserted: 2 },
      fees: { inserted: 1 },
      guides: { inserted: 24 },
      package_sites_changed: 35,
    });
    expect(await count("select count(*) n from public.packages where is_published")).toBe(19);
    expect(await count("select count(*) n from public.dive_sites where is_published")).toBe(9);
    expect(
      await count(
        "select count(*) n from public.dive_sites where verification_status = 'researched' and is_published",
      ),
    ).toBe(0);
    expect(await count("select count(*) n from public.fees where is_published")).toBe(0);
    expect(
      await count("select count(*) n from public.dive_sites where validation_notes is not null"),
    ).toBeGreaterThan(0);
  });

  it("is idempotent: a second run changes nothing", async () => {
    const before = await client.query("select max(updated_at) m from public.dive_sites");
    const report = await loadData(client, data);
    expect(report.dive_sites).toEqual({ inserted: 0, updated: 0, unchanged: 20 });
    expect(report.packages).toEqual({ inserted: 0, updated: 0, unchanged: 19 });
    expect(report.fees).toEqual({ inserted: 0, updated: 0, unchanged: 1 });
    expect(report.guides).toEqual({ inserted: 0, updated: 0, unchanged: 24 });
    expect(report.package_sites_changed).toBe(0);
    const after = await client.query("select max(updated_at) m from public.dive_sites");
    expect(after.rows[0]).toEqual(before.rows[0]);
  });

  it("derives the guide and filming rules from the site type", async () => {
    const rows = await client.query<{
      slug: string;
      requires_cave_guide: boolean;
      filming_allowed: boolean;
    }>("select slug, requires_cave_guide, filming_allowed from public.dive_sites");
    const bySlug = Object.fromEntries(rows.rows.map((r) => [r.slug, r]));
    expect(bySlug["tulum-reef"]).toMatchObject({
      requires_cave_guide: false,
      filming_allowed: true,
    });
    expect(bySlug["casa-cenote"]).toMatchObject({
      requires_cave_guide: false,
      filming_allowed: false,
    });
    expect(bySlug["angelita"]).toMatchObject({ requires_cave_guide: true, filming_allowed: false });
    const gated = await client.query<{ r: number }>(
      "select public.package_min_cert_rank(id) r from public.packages where slug = 'adv-pit-dos-ojos'",
    );
    expect(gated.rows[0]?.r).toBe(2);
  });

  it("hides placeholder guides publicly, yet every published package can be assigned in both languages", async () => {
    expect(await count("select count(*) n from public.guide_public_profiles")).toBe(0);
    const gaps = await client.query<{ slug: string; lang: string }>(`
      select p.slug, l.lang
      from public.packages p cross join (values ('en'), ('es')) as l(lang)
      where p.is_published and not exists (
        select 1 from public.guides g
        where g.is_active
          and exists (select 1 from public.guide_zones gz where gz.guide_id = g.id and gz.zone_code = p.zone)
          and g.max_cert_rank >= public.package_min_cert_rank(p.id)
          and (not public.package_requires_cave_guide(p.id) or g.is_cave_certified)
          and l.lang::public.briefing_language = any (g.languages))`);
    expect(gaps.rows).toEqual([]);
  });

  it("never rewrites guide activation or the round-robin counters", async () => {
    await client.query(
      "update public.guides set is_active = false, assigned_count = 7, is_placeholder = false where slug = 'placeholder-guide-01'",
    );
    const changed = structuredClone(data);
    const g = changed.guides.find((x) => x.slug === "placeholder-guide-01");
    if (!g) throw new Error("fixture missing");
    g.display_name = "Renamed";
    const report = await loadData(client, changed);
    expect(report.guides.updated).toBe(1);
    const row = await client.query(
      "select display_name, is_active, assigned_count, is_placeholder from public.guides where slug = 'placeholder-guide-01'",
    );
    expect(row.rows[0]).toEqual({
      display_name: "Renamed",
      is_active: false,
      assigned_count: 7,
      is_placeholder: false,
    });
  });

  it("updates changed content but never touches status, publish state or fee decisions", async () => {
    const changed = structuredClone(data);
    const site = changed.sites.find((s) => s.slug === "carwash");
    if (!site) throw new Error("fixture missing");
    site.max_depth_m = 16;
    site.verification_status = "researched"; // a file edit must not demote a published row
    site.is_published = false;
    await client.query(
      "update public.fees set included_in_package = false where code = 'cozumel_marine_park'",
    );

    const report = await loadData(client, changed);
    expect(report.dive_sites.updated).toBe(1);
    const row = await client.query(
      "select max_depth_m, verification_status, is_published from public.dive_sites where slug = 'carwash'",
    );
    expect(row.rows[0]).toEqual({
      max_depth_m: "16.0",
      verification_status: "brochure",
      is_published: true,
    });
    const fee = await client.query(
      "select included_in_package from public.fees where code = 'cozumel_marine_park'",
    );
    expect(fee.rows[0]).toEqual({ included_in_package: false });
  });

  it("protects rows the client has already verified", async () => {
    await client.query(
      "update public.dive_sites set verification_status = 'client_verified' where slug = 'dreamgate'",
    );
    const changed = structuredClone(data);
    const site = changed.sites.find((s) => s.slug === "dreamgate");
    if (!site) throw new Error("fixture missing");
    site.max_depth_m = 12;

    const report = await loadData(client, changed);
    expect(report.protected).toContain("dive_sites:dreamgate");
    const row = await client.query(
      "select max_depth_m from public.dive_sites where slug = 'dreamgate'",
    );
    expect(row.rows[0]).toEqual({ max_depth_m: "9.0" });
  });

  it("rolls back everything when the database rejects a row", async () => {
    await client.query("truncate public.package_sites, public.packages, public.dive_sites cascade");
    const bad = structuredClone(data);
    const pkg = bad.packages[3];
    if (!pkg) throw new Error("fixture missing");
    pkg.sites = ["no-such-site"]; // passes shape checks, fails the foreign-key insert
    await expect(loadData(client, bad)).rejects.toThrow("unknown site");
    expect(await count("select count(*) n from public.dive_sites")).toBe(0);
  });
  it("links every guide to the zones listed in its file", async () => {
    const expected = data.guides.reduce((n, g) => n + g.zones.length, 0);
    expect(await count("select count(*) n from public.guide_zones")).toBe(expected);
    expect(
      await count(
        "select count(*) n from public.guides g where not exists (select 1 from public.guide_zones z where z.guide_id = g.id)",
      ),
    ).toBe(0);
  });

  it("keeps guide zones in step with the file: adds new links and removes dropped ones", async () => {
    const changed = structuredClone(data);
    const g = changed.guides[0];
    if (!g) throw new Error("fixture missing");
    g.zones = ["riviera_maya"];
    const report = await loadData(client, changed);
    expect(report.guide_zones_changed).toBeGreaterThan(0);
    const rows = await client.query<{ zone_code: string }>(
      "select z.zone_code from public.guide_zones z join public.guides g on g.id = z.guide_id where g.slug = $1",
      [g.slug],
    );
    expect(rows.rows.map((r) => r.zone_code)).toEqual(["riviera_maya"]);
    const restored = await loadData(client, data);
    expect(restored.guide_zones_changed).toBeGreaterThan(0);
    expect((await loadData(client, data)).guide_zones_changed).toBe(0);
  });

  it("rejects content for an unknown zone with a readable message and writes nothing", async () => {
    const changed = structuredClone(data);
    const site = changed.sites[0];
    if (!site) throw new Error("fixture missing");
    site.zone = "atlantis";
    await expect(loadData(client, changed)).rejects.toThrow(/unknown zone\(s\): atlantis/);
    expect(await count("select count(*) n from public.dive_sites where zone = 'atlantis'")).toBe(0);
  });

  it("loads content for a zone added as data, with no code change", async () => {
    await client.query(
      "insert into public.zones (code, name) values ('playa_del_carmen', '{\"en\":\"Playa del Carmen\"}') on conflict do nothing",
    );
    const changed = structuredClone(data);
    const site = changed.sites.find((x) => x.slug === "chac-mool");
    if (!site) throw new Error("fixture missing");
    site.zone = "playa_del_carmen";
    await loadData(client, changed);
    expect(
      await count("select count(*) n from public.dive_sites where zone = 'playa_del_carmen'"),
    ).toBe(1);
    await loadData(client, data);
    await client.query("delete from public.zones where code = 'playa_del_carmen'");
  });
});
