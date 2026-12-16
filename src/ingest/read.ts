import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import type { ZodType } from "zod";
import { AddOnsFile, FeesFile, GuidesFile, PackagesFile, SiteFile } from "./schema.js";
import type { SourceBundle } from "./normalize.js";

function readYaml<T>(path: string, schema: ZodType<T>): T {
  const result = schema.safeParse(parse(readFileSync(path, "utf8")));
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    throw new Error(`${path}\n- ${issues.join("\n- ")}`);
  }
  return result.data;
}

/** Reads and schema-validates every curated source file under `dataDir`. */
export function readSources(dataDir: string): SourceBundle {
  const siteDir = join(dataDir, "sites");
  const sites = readdirSync(siteDir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => readYaml(join(siteDir, f), SiteFile));
  return {
    sites,
    packages: readYaml(join(dataDir, "packages.yaml"), PackagesFile).packages,
    addOns: readYaml(join(dataDir, "add-ons.yaml"), AddOnsFile).add_ons,
    fees: readYaml(join(dataDir, "fees.yaml"), FeesFile).fees,
    guides: readYaml(join(dataDir, "guides.yaml"), GuidesFile).guides,
  };
}
