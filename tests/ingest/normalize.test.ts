import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NormalizationError, normalize, type SourceBundle } from "../../src/ingest/normalize.js";
import { readSources } from "../../src/ingest/read.js";
import { GuideFile, PackageFile, SiteFile } from "../../src/ingest/schema.js";

const dataDir = fileURLToPath(new URL("../../data", import.meta.url));
function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("expected a value");
  return value;
}
const real = (): SourceBundle => structuredClone(readSources(dataDir));

describe("brochure data files", () => {
  it("normalizes with the expected counts and prices in centavos", () => {
    const data = normalize(real());
    expect(data.sites).toHaveLength(20);
    expect(data.packages).toHaveLength(19);
    expect(data.addOns.map((a) => [a.code, a.price_cents])).toEqual([
      ["dive_computer", 20000],
      ["gopro", 25000],
    ]);
    expect(data.packages.find((p) => p.slug === "adv-taak-bi-luum-dreamgate")?.price_cents).toBe(
      330000,
    );
  });

  it("flags only the GoPro for the filming notice and Dreamgate for buoyancy", () => {
    const data = normalize(real());
    expect(data.addOns.filter((a) => a.requires_filming_notice).map((a) => a.code)).toEqual([
      "gopro",
    ]);
    expect(data.sites.find((s) => s.slug === "dreamgate")?.requires_buoyancy_check).toBe(true);
  });

  it("keeps the Cozumel marine park fee as an unpublished placeholder", () => {
    const fee = normalize(real()).fees[0];
    expect(fee).toMatchObject({
      code: "cozumel_marine_park",
      amount_cents: 22500,
      included_in_package: null,
      verification_status: "researched",
      is_published: false,
    });
  });

  it("never gates a package below its hardest site", () => {
    for (const p of normalize(real()).packages) {
      if (p.slug.startsWith("adv-")) expect(p.min_cert_rank).toBe(2);
      if (p.kind === "first_dive") expect(p.min_cert_rank).toBe(0);
    }
  });
});

describe("researched sites", () => {
  it("are never published, carry sources and notes, and stay within the rank rule", () => {
    const researched = normalize(real()).sites.filter(
      (s) => s.verification_status === "researched",
    );
    expect(researched).toHaveLength(11);
    for (const s of researched) {
      expect(s.is_published).toBe(false);
      expect(s.source_urls.length).toBeGreaterThan(0);
      expect(s.validation_notes).toBeTruthy();
      if (s.max_depth_m !== null && s.max_depth_m > 18)
        expect(s.min_cert_rank).toBeGreaterThanOrEqual(2);
    }
  });

  it("covers the planned Riviera Maya and Cozumel sites", () => {
    const slugs = new Set(normalize(real()).sites.map((s) => s.slug));
    for (const s of [
      "chac-mool",
      "tajma-ha",
      "jardin-del-eden",
      "zapote",
      "palancar-gardens",
      "palancar-caves",
      "palancar-horseshoe",
      "santa-rosa-wall",
      "paso-del-cedral",
      "punta-sur",
      "c53-wreck",
    ]) {
      expect(slugs.has(s), s).toBe(true);
    }
  });
});

describe("placeholder guides", () => {
  it("are all flagged as placeholders and cover every published package in both languages", () => {
    const data = normalize(real());
    expect(data.guides).toHaveLength(24);
    expect(data.guides.every((g) => g.is_placeholder)).toBe(true);
    expect(data.warnings.filter((w) => w.includes("no active guide"))).toEqual([]);
  });

  it("warns when a published package has no eligible guide for a language", () => {
    const b = real();
    for (const g of b.guides) if (g.is_cave_certified) g.is_active = false;
    const out = normalize(b);
    expect(out.warnings.some((w) => w.includes("no active guide can take a en briefing"))).toBe(
      true,
    );
  });

  it("rejects non-briefing languages and duplicate slugs", () => {
    const g = must(real().guides[0]);
    expect(GuideFile.safeParse({ ...g, languages: ["fr"] }).success).toBe(false);
    const b = real();
    b.guides.push(structuredClone(g));
    expect(() => normalize(b)).toThrow("duplicate guide slug");
  });
});

describe("normalizer rules", () => {
  const fail = (mutate: (b: SourceBundle) => void): string => {
    const b = real();
    mutate(b);
    try {
      normalize(b);
    } catch (e) {
      expect(e).toBeInstanceOf(NormalizationError);
      return (e as Error).message;
    }
    throw new Error("expected normalize to throw");
  };

  it("refuses to publish researched records", () => {
    const msg = fail((b) => {
      const s = must(b.sites[0]);
      s.verification_status = "researched";
      s.validation_notes = "x";
    });
    expect(msg).toContain("cannot be published");
  });

  it("requires validation notes on researched records", () => {
    const msg = fail((b) => {
      const s = must(b.sites[0]);
      s.verification_status = "researched";
      s.publish = false;
      delete s.validation_notes;
    });
    expect(msg).toContain("validation_notes");
  });

  it("raises a package floor to its hardest site instead of trusting the file", () => {
    const b = real();
    const p = must(b.packages.find((x) => x.slug === "adv-pit-dos-ojos"));
    p.min_cert_rank = 1;
    const out = normalize(b);
    expect(out.packages.find((x) => x.slug === "adv-pit-dos-ojos")?.min_cert_rank).toBe(2);
    expect(out.warnings.join("\n")).toContain("raised 1 -> 2");
  });

  it("rejects first-dive packages that include a certified-only site", () => {
    expect(fail((b) => (must(b.packages[0]).sites = ["dos-ojos"]))).toContain("first-dive");
  });

  it("rejects unknown sites, duplicates and zone mismatches", () => {
    expect(fail((b) => (must(b.packages[0]).sites = ["nope"]))).toContain('unknown site "nope"');
    expect(fail((b) => b.sites.push(structuredClone(must(b.sites[0]))))).toContain(
      "duplicate site slug",
    );
    expect(fail((b) => (must(b.packages[0]).zone = "cozumel"))).toContain(
      "is in tulum, package is in cozumel",
    );
  });

  it("requires a notice on buoyancy-flagged sites and rank 3 on cave sites", () => {
    expect(
      fail((b) => {
        const s = must(b.sites[0]);
        s.requires_buoyancy_check = true;
        delete s.buoyancy_notice;
      }),
    ).toContain("buoyancy_notice");
    expect(
      fail((b) => {
        const s = must(b.sites[0]);
        s.site_type = "cenote_cave";
        s.min_cert_rank = 2;
      }),
    ).toContain("rank 3");
  });

  it("blocks publishing a fee whose inclusion is undecided", () => {
    const msg = fail((b) => {
      const f = must(b.fees[0]);
      f.verification_status = "client_verified";
      f.publish = true;
    });
    expect(msg).toContain("undecided");
  });

  it("rejects unknown locales and non-integer prices at the schema level", () => {
    expect(
      SiteFile.safeParse({ ...must(real().sites[0]), summary: { en: "x", it: "y" } }).success,
    ).toBe(false);
    expect(PackageFile.safeParse({ ...must(real().packages[0]), price_mxn: 10.5 }).success).toBe(
      false,
    );
  });
});
