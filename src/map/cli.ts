import { buildMap, computeMap } from "./build";
import { fetchMapRaw, fetchStockingRaw } from "./fetch";

function report(): void {
  const { stats } = computeMap();
  const header = ["id", "tier", "ramps", "habitat", "stocking", "skipped", "stocking source"];
  console.log(header.join("\t"));
  for (const row of stats) {
    console.log(
      [
        row.id,
        row.tier,
        row.ramps,
        row.attractors,
        row.stocking,
        row.skippedPoints,
        row.stockingStatus + (row.stockingDetail ? ` (${row.stockingDetail})` : ""),
      ].join("\t"),
    );
  }
  const issues: string[] = [];
  for (const row of stats) {
    if (row.ramps === 0) issues.push(`${row.id}: no matched access points`);
    if (row.unmatchedRamps.length > 0) {
      issues.push(`${row.id}: unmatched ramp names ${row.unmatchedRamps.join(", ")}`);
    }
    if (row.unmatchedHabitat.length > 0) {
      issues.push(`${row.id}: unmatched habitat names ${row.unmatchedHabitat.join(", ")}`);
    }
    if (row.stockingStatus !== "ok") {
      issues.push(`${row.id}: stocking ${row.stockingStatus}${row.stockingDetail ? ` — ${row.stockingDetail}` : ""}`);
    }
    for (const skipped of row.skippedDetails) {
      issues.push(
        `${row.id}: skipped ${skipped.source} (${skipped.reason}) — ${skipped.label} at ${skipped.lat},${skipped.lon}`,
      );
    }
    for (const record of row.excludedAccess) {
      issues.push(
        `${row.id}: excluded ${record.access_type} access — ${record.label} (${record.tpwaid})`,
      );
    }
  }
  if (issues.length > 0) {
    console.log("\nIssues:");
    for (const issue of issues) console.log(`- ${issue}`);
  }
}

const command = process.argv[2];
try {
  if (command === "fetch") {
    await fetchMapRaw();
  } else if (command === "stocking") {
    await fetchStockingRaw();
  } else if (command === "build") {
    buildMap();
  } else if (command === "report") {
    report();
  } else if (command === "refresh") {
    await fetchMapRaw();
    buildMap();
    report();
  } else {
    console.error("Usage: tsx src/map/cli.ts <fetch|stocking|build|report|refresh>");
    process.exitCode = 1;
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
