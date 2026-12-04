import path from "node:path";
import { parseArgs } from "node:util";
import { writeJson, writeText } from "../io";
import { rawStateDir } from "../paths";
import {
  auditCoverage,
  formatCoverageReport,
  formatCoverageSummary,
} from "./coverage";

const HELP = `coverage audit

Usage:
  tsx src/audit/cli.ts --state tx [--curated] [--fetch] [--refresh] [--limit N] [--json FILE] [--report FILE]

Options:
  --state     Two-letter state code (default: tx)
  --curated   Audit curated waterbodies instead of index-only ones; reports parser warnings and source-vs-YAML species gaps
  --fetch     Fetch missing raw waterbody snapshots
  --refresh   Re-fetch every audited snapshot
  --limit     Audit only the first N selected waterbodies
  --json      JSON detail output (default: raw/audit/<state>-coverage.json)
  --report    Optional Markdown report path
`;

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      state: { type: "string", default: "tx" },
      curated: { type: "boolean", default: false },
      fetch: { type: "boolean", default: false },
      refresh: { type: "boolean", default: false },
      limit: { type: "string" },
      json: { type: "string" },
      report: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help) {
    console.log(HELP);
    return;
  }

  const state = values.state.toUpperCase();
  const limit = values.limit ? Number.parseInt(values.limit, 10) : undefined;
  if (limit != null && (!Number.isInteger(limit) || limit < 1)) {
    throw new Error("--limit must be a positive integer");
  }

  const audit = await auditCoverage({
    state,
    curated: values.curated,
    fetchMissing: values.fetch || values.refresh,
    refresh: values.refresh,
    limit,
  });

  const jsonPath =
    values.json ?? path.join(rawStateDir(state), "audit", `${state.toLowerCase()}-coverage.json`);
  writeJson(jsonPath, audit);
  console.log(formatCoverageSummary(audit));
  console.log(`wrote ${jsonPath}`);

  if (values.report) {
    writeText(values.report, formatCoverageReport(audit));
    console.log(`wrote ${values.report}`);
  }

  if (audit.summary.errors > 0) {
    console.error(`warning: ${audit.summary.errors} page(s) could not be audited`);
    process.exitCode = 1;
  }
  if (
    values.curated &&
    (audit.summary.curated_with_warnings > 0 ||
      audit.summary.curated_with_missing_species > 0)
  ) {
    console.error(
      `warning: ${audit.summary.curated_with_warnings} waterbody(ies) with parser warnings, ${audit.summary.curated_with_missing_species} with source species missing from YAML`,
    );
    process.exitCode = 1;
  }
}

main().catch((err: unknown) => {
  console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
