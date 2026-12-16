import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { loadEnv } from "../env.js";
import { loadData } from "./load.js";
import { NormalizationError, normalize } from "./normalize.js";
import { readSources } from "./read.js";

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const dataDir = join(fileURLToPath(new URL("../../data", import.meta.url)));

  const data = normalize(readSources(dataDir));
  for (const w of data.warnings) console.warn(`warning: ${w}`);
  console.log(
    `validated: ${data.sites.length} sites, ${data.packages.length} packages, ` +
      `${data.addOns.length} add-ons, ${data.fees.length} fees, ${data.guides.length} guides`,
  );
  if (args.has("--validate-only")) return;

  const client = new Client({ connectionString: loadEnv().DATABASE_URL });
  await client.connect();
  try {
    const report = await loadData(client, data, { dryRun });
    console.log(JSON.stringify(report, null, 2));
    if (dryRun) console.log("dry run: transaction rolled back, nothing was written");
  } finally {
    await client.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof NormalizationError ? err.message : err);
  process.exitCode = 1;
});
