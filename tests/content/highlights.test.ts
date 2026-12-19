import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HIGHLIGHT_CODES } from "../../src/lib/content/highlights";

const LOCALES = ["en", "es", "fr", "de", "ru"] as const;

function labels(locale: string): Record<string, string> {
  const raw = readFileSync(new URL(`../../messages/${locale}.json`, import.meta.url), "utf8");
  return (JSON.parse(raw) as { highlights?: Record<string, string> }).highlights ?? {};
}

describe("highlight vocabulary", () => {
  it("has a label for every code in every locale and no stray labels", () => {
    for (const locale of LOCALES) {
      const l = labels(locale);
      expect(Object.keys(l).sort(), locale).toEqual([...HIGHLIGHT_CODES].sort());
      for (const code of HIGHLIGHT_CODES) expect(l[code]?.trim(), `${locale}.${code}`).toBeTruthy();
    }
  });
});
