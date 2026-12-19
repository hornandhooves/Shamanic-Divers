import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { loadEnv } from "../env.js";
import { localeGaps, readReviews, reviewReport } from "./content.js";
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
  if (!args.has("--allow-missing-locales")) {
    const gaps = localeGaps(data);
    if (gaps.length > 0)
      throw new Error(`Published content is missing locales:\n- ${gaps.join("\n- ")}`);
    console.log("locales: all published content has en, es, fr, de, ru");
  }
  if (args.has("--require-reviewed") || args.has("--review-report")) {
    const report = reviewReport(data, readReviews(dataDir));
    console.log(
      `reviews: ${report.totals.signedOff}/${report.totals.required} locale sign-offs current`,
    );
    for (const [locale, keys] of Object.entries(report.pending))
      console.log(`  ${locale}: ${keys.length} pending`);
    for (const s of report.stale) console.warn(`stale: ${s}`);
    if (args.has("--require-reviewed") && report.totals.signedOff < report.totals.required) {
      throw new Error("Native-speaker review is incomplete (launch blocker).");
    }
  }
  if (args.has("--validate-only") || args.has("--review-report")) return;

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
