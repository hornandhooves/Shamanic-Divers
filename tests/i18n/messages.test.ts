import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCALES } from "../../src/i18n/routing";

const dir = join(import.meta.dirname, "../../messages");

type Tree = { [key: string]: string | Tree };

function load(locale: string): Tree {
  return JSON.parse(readFileSync(join(dir, `${locale}.json`), "utf8")) as Tree;
}

function flatten(tree: Tree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [`${prefix}${key}`] : flatten(value, `${prefix}${key}.`),
  );
}

describe("UI message dictionaries", () => {
  it("has exactly one file per supported locale", () => {
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(".json", ""))
      .sort();
    expect(files).toEqual([...LOCALES].sort());
  });

  const enKeys = flatten(load("en")).sort();

  for (const locale of LOCALES.filter((l) => l !== "en")) {
    it(`${locale} has the same keys as en (no missing, no extra)`, () => {
      expect(flatten(load(locale)).sort()).toEqual(enKeys);
    });

    it(`${locale} has no empty strings`, () => {
      const empty = flatten(load(locale)).filter((key) => {
        let node: string | Tree = load(locale);
        for (const part of key.split(".")) node = (node as Tree)[part] as string | Tree;
        return typeof node === "string" && node.trim() === "";
      });
      expect(empty).toEqual([]);
    });
  }
});
