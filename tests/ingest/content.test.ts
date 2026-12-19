import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LOCALES } from "../../src/i18n/routing";
import {
  CONTENT_LOCALES,
  contentHash,
  localeGaps,
  newSignOffs,
  publishedRecords,
  readReviews,
  reviewReport,
} from "../../src/ingest/content";
import { normalize } from "../../src/ingest/normalize";
import { readSources } from "../../src/ingest/read";

const dataDir = join(fileURLToPath(new URL("../../data", import.meta.url)));
const real = () => normalize(readSources(dataDir));

function fullSite(data: ReturnType<typeof real>) {
  const all = { en: "a", es: "b", fr: "c", de: "d", ru: "e" };
  for (const s of data.sites) {
    s.summary = all;
    s.description = all;
    s.buoyancy_notice = s.requires_buoyancy_check ? all : s.buoyancy_notice;
  }
  for (const p of data.packages) {
    p.name = all;
    if (p.description) p.description = all;
  }
  for (const a of data.addOns) {
    a.name = all;
    if (a.description) a.description = all;
  }
  return data;
}

describe("content locales", () => {
  it("matches the UI locales", () => {
    expect([...CONTENT_LOCALES]).toEqual([...LOCALES]);
  });

  it("reports every published record that lacks a locale", () => {
    const data = real();
    const dreamgate = data.sites.find((s) => s.slug === "dreamgate");
    const gopro = data.addOns.find((x) => x.code === "gopro");
    if (!dreamgate || !gopro) throw new Error("fixtures missing");
    delete (dreamgate.buoyancy_notice as Record<string, string>).de;
    delete (gopro.name as Record<string, string>).ru;
    const gaps = localeGaps(data);
    expect(gaps).toContain("site:dreamgate.buoyancy_notice: missing de");
    expect(gaps).toContain("add_on:gopro.name: missing ru");
    expect(gaps.every((g) => !g.startsWith("site:zapote"))).toBe(true); // unpublished sites are exempt
  });

  it("passes when every published text has 5 locales", () => {
    expect(localeGaps(fullSite(real()))).toEqual([]);
  });

  it("flags a published site that has no description at all", () => {
    const data = fullSite(real());
    const site = data.sites.find((s) => s.is_published);
    if (!site) throw new Error("no published site");
    site.description = null;
    expect(localeGaps(data).some((g) => g.includes(`site:${site.slug}.description`))).toBe(true);
  });
});

describe("native-speaker review gate", () => {
  it("starts with every non-English locale pending", () => {
    const data = fullSite(real());
    const report = reviewReport(data, readReviews(dataDir));
    expect(report.totals.signedOff).toBe(0);
    expect(report.totals.required).toBe(publishedRecords(data).length * 4);
  });

  it("accepts a current sign-off and invalidates it after an edit", () => {
    const data = fullSite(real());
    const rec = publishedRecords(data).find((r) => r.key === "site:dreamgate");
    if (!rec) throw new Error("dreamgate missing");
    const file = {
      reviews: [
        {
          key: "site:dreamgate",
          locale: "es" as const,
          reviewer: "Test",
          date: "2026-12-20",
          hash: contentHash(rec, "es"),
        },
      ],
    };
    expect(reviewReport(data, file).totals.signedOff).toBe(1);

    const site = data.sites.find((s) => s.slug === "dreamgate");
    if (!site) throw new Error("dreamgate missing");
    (site.buoyancy_notice as Record<string, string>).es = "texto cambiado";
    const after = reviewReport(data, file);
    expect(after.totals.signedOff).toBe(0);
    expect(after.stale[0]).toMatch(/site:dreamgate \(es\)/);
  });

  it("creates sign-offs only for text that has none, and they are current", () => {
    const data = fullSite(real());
    const empty = { reviews: [] };
    const first = newSignOffs(data, empty, "es", "Test", "2026-12-19");
    expect(first).toHaveLength(publishedRecords(data).length);
    expect(reviewReport(data, { reviews: first }).totals.signedOff).toBe(first.length);
    expect(newSignOffs(data, { reviews: first }, "es", "Test", "2026-12-19")).toEqual([]);
    expect(() => newSignOffs(data, empty, "en", "Test", "2026-12-19")).toThrow(/English/);
  });
});
