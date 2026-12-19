import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTENT_LOCALES, localeGaps, publishedRecords } from "../../src/ingest/content";
import { normalize } from "../../src/ingest/normalize";
import { readSources } from "../../src/ingest/read";

const data = normalize(readSources(join(fileURLToPath(new URL("../../data", import.meta.url)))));
const numbers = (s: string): string[] => (s.match(/\d+/g) ?? []).sort();

describe("seed translations", () => {
  it("covers every locale for all published content", () => {
    expect(localeGaps(data)).toEqual([]);
  });

  it("keeps every number identical across locales (depths, distances, prices of facts)", () => {
    for (const r of publishedRecords(data)) {
      for (const [field, text] of Object.entries(r.fields)) {
        const expected = numbers(text.en ?? "");
        for (const locale of CONTENT_LOCALES) {
          expect(numbers(text[locale] ?? ""), `${r.key}.${field} (${locale})`).toEqual(expected);
        }
      }
    }
  });

  it("keeps brand and place names untouched in every locale", () => {
    for (const r of publishedRecords(data)) {
      const en = r.fields.description?.en ?? "";
      for (const name of ["Dreamgate", "Angelita", "Dos Ojos"]) {
        if (!en.includes(name)) continue;
        for (const locale of CONTENT_LOCALES) {
          expect(r.fields.description?.[locale], `${r.key} (${locale})`).toContain(name);
        }
      }
    }
  });

  it("names the Divemaster approval in every Dreamgate notice", () => {
    const notice = data.sites.find((s) => s.slug === "dreamgate")?.buoyancy_notice as Record<
      string,
      string
    >;
    for (const locale of CONTENT_LOCALES) expect(notice[locale]).toMatch(/Divemaster|дайвмастер/);
  });
});
