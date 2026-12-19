import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/** Brochure facts that must never drift in the curated site files. */
function site(slug: string): { max_depth_m?: number; description?: { en: string } } {
  return parse(readFileSync(new URL(`../../data/sites/${slug}.yaml`, import.meta.url), "utf8"));
}

describe("brochure facts in site files", () => {
  it("keeps maximum depths", () => {
    expect(site("casa-cenote").max_depth_m).toBe(6);
    expect(site("carwash").max_depth_m).toBe(15);
    expect(site("dreamgate").max_depth_m).toBe(9);
    expect(site("angelita").max_depth_m).toBe(55);
  });

  it("states the deep-cenote numbers in the right site", () => {
    const pit = site("the-pit").description?.en ?? "";
    expect(pit).toMatch(/between 12 and 18 meters/i);
    expect(pit).toMatch(/at 30 meters/);
    expect(pit).not.toMatch(/55|35 meters|3 meters thick/);

    const angelita = site("angelita").description?.en ?? "";
    expect(angelita).toMatch(/55 meters/);
    expect(angelita).toMatch(/above 35 meters/);
    expect(angelita).toMatch(/about 3 meters thick/);
    expect(angelita).toMatch(/halocline is also at 30 meters/);
  });

  it("keeps the Dreamgate buoyancy and Divemaster approval wording", () => {
    const d = site("dreamgate").description?.en ?? "";
    expect(d).toMatch(/buoyancy must be demonstrated/);
    expect(d).toMatch(/Divemaster must give approval/);
  });
});
