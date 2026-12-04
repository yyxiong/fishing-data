import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import { parse as parseYaml } from "yaml";
import { auditNumericClaims, type NumericVariant } from "./numeric-claims";

interface Evidence {
  field_path?: string;
  quote?: string;
  locator?: string;
}

interface Variant extends NumericVariant {
  id?: string;
  evidence?: Evidence[];
}

interface RegulationSet {
  id?: string;
  status?: string;
  verified?: unknown;
  variants?: Variant[];
}

interface Snapshot {
  url?: string;
  fetched_at?: string;
  sha256?: string;
}

interface StatewideFile {
  snapshot?: Snapshot;
  sets?: RegulationSet[];
}

interface WaterbodyFile extends StatewideFile {
  waterbody?: {
    id?: string;
    official_water_id?: string;
  };
}

const ROOT = process.cwd();
const STATE = "tx";
const STATEWIDE_SOURCE = "tx-tpwd-freshwater-bag-length-limits";
const WATERBODY_SOURCE = "tx-tpwd-waterbody";
const DATA = path.join(ROOT, "data", "states", STATE);
const RAW = path.join(ROOT, "raw", STATE);
const strictSnapshot = process.argv.includes("--strict-snapshot");
const includeDraft = process.argv.includes("--include-draft");

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function normalize(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function pageText(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, noscript").remove();
  return normalize($("body").text() || $("html").text());
}

function readYamlFile(file: string): unknown {
  return parseYaml(fs.readFileSync(file, "utf8"));
}

function listWaterbodyFiles(): string[] {
  const dir = path.join(DATA, "waterbodies");
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".yml") && name !== "index.yml")
    .sort()
    .map((name) => path.join(dir, name));
}

function evidenceOf(set: RegulationSet): { variant: Variant; evidence: Evidence }[] {
  return (set.variants ?? []).flatMap((variant) =>
    (variant.evidence ?? []).map((evidence) => ({ variant, evidence })),
  );
}

const failures: string[] = [];
const warnings: string[] = [];
let filesChecked = 0;
let publishedSets = 0;
let draftSets = 0;
let quotesChecked = 0;
let quotesMissing = 0;
let numericClaimsChecked = 0;
let numericClaimsUnexplained = 0;

const textCache = new Map<string, string>();

function sourceText(rawFile: string): string | undefined {
  if (!fs.existsSync(rawFile)) return undefined;
  const cached = textCache.get(rawFile);
  if (cached) return cached;
  const text = pageText(fs.readFileSync(rawFile, "utf8"));
  textCache.set(rawFile, text);
  return text;
}

function checkSnapshot(
  label: string,
  rawFile: string,
  snapshot: Snapshot | undefined,
): void {
  if (!snapshot?.sha256) {
    failures.push(`${label}: missing snapshot.sha256`);
    return;
  }
  if (!fs.existsSync(rawFile)) {
    failures.push(`${label}: missing ${path.relative(ROOT, rawFile)}; run npm run fetch:tx`);
    return;
  }
  const actual = sha256(fs.readFileSync(rawFile, "utf8"));
  if (actual !== snapshot.sha256) {
    const message = `${label}: snapshot sha256 differs from raw (file ${snapshot.sha256.slice(0, 12)}…, raw ${actual.slice(0, 12)}…); re-fetch and update YAML before publishing`;
    if (strictSnapshot) failures.push(message);
    else warnings.push(message);
  }
}

function checkSets(
  label: string,
  sets: RegulationSet[],
  rawForSource: (sourceId: string | undefined) => string | undefined,
): void {
  const fileVariants = sets.flatMap((entry) => entry.variants ?? []);
  for (const set of sets) {
    if (set.status === "published") publishedSets += 1;
    else if (set.status === "draft") {
      if (!includeDraft) continue;
      draftSets += 1;
    } else {
      continue;
    }
    if (set.status === "published" && !set.verified) {
      warnings.push(`${label} > ${set.id ?? "<set>"}: published without verified metadata`);
    }
    const rawFile = rawForSource((set as RegulationSet & { source_id?: string }).source_id);
    if (!rawFile) {
      failures.push(
        `${label} > ${set.id ?? "<set>"}: no raw snapshot mapping for source_id`,
      );
      continue;
    }
    const text = sourceText(rawFile);
    if (text === undefined) {
      failures.push(
        `${label} > ${set.id ?? "<set>"}: missing ${path.relative(ROOT, rawFile)}; run npm run fetch:tx`,
      );
      continue;
    }
    const allEvidence = evidenceOf(set);
    if (allEvidence.length === 0) {
      failures.push(
        `${label} > ${set.id ?? "<set>"}: ${set.status ?? "unknown"} set without evidence quotes`,
      );
      continue;
    }
    for (const { variant, evidence } of allEvidence) {
      const quote = evidence.quote?.trim();
      if (!quote) {
        failures.push(
          `${label} > ${set.id ?? "<set>"} > ${variant.id ?? "<variant>"}: empty evidence quote`,
        );
        continue;
      }
      quotesChecked += 1;
      if (!text.includes(normalize(quote))) {
        quotesMissing += 1;
        failures.push(
          `${label} > ${set.id ?? "<set>"} > ${variant.id ?? "<variant>"} > ${evidence.field_path ?? "<field>"}: quote not found in ${path.relative(ROOT, rawFile)}\n    quote: ${quote.slice(0, 180)}${quote.length > 180 ? "…" : ""}`,
        );
        continue;
      }
      const numeric = auditNumericClaims(variant, quote, fileVariants);
      numericClaimsChecked += numeric.checked;
      for (const claim of numeric.unexplained) {
        numericClaimsUnexplained += 1;
        failures.push(
          `${label} > ${set.id ?? "<set>"} > ${variant.id ?? "<variant>"} > ${evidence.field_path ?? "<field>"}: quote claims ${claim.label} ${claim.value}, but no ${claim.field} field in this file has that value\n    quote: ${quote.slice(0, 180)}${quote.length > 180 ? "…" : ""}`,
        );
      }
    }
  }
}

function main(): void {
  if (!fs.existsSync(DATA)) {
    console.error(
      `Run this script from the fishing-data repository root. Missing ${path.relative(ROOT, DATA)}.`,
    );
    process.exit(2);
  }

  const statewideFile = path.join(DATA, "statewide.yml");
  if (!fs.existsSync(statewideFile)) {
    console.error("Missing data/states/tx/statewide.yml");
    process.exit(2);
  }
  const statewideRaw = path.join(RAW, "statewide.html");
  const statewide = readYamlFile(statewideFile) as StatewideFile;
  filesChecked += 1;
  checkSnapshot(
    path.relative(ROOT, statewideFile),
    statewideRaw,
    statewide.snapshot,
  );
  checkSets(
    path.relative(ROOT, statewideFile),
    statewide.sets ?? [],
    (sourceId) => (sourceId === STATEWIDE_SOURCE ? statewideRaw : undefined),
  );

  for (const file of listWaterbodyFiles()) {
    const doc = readYamlFile(file) as WaterbodyFile;
    const waterId = doc.waterbody?.official_water_id;
    if (!waterId) {
      failures.push(`${path.relative(ROOT, file)}: missing waterbody.official_water_id`);
      continue;
    }
    const waterbodyRaw = path.join(RAW, "waterbodies", `${waterId}.html`);
    filesChecked += 1;
    checkSnapshot(path.relative(ROOT, file), waterbodyRaw, doc.snapshot);
    checkSets(
      path.relative(ROOT, file),
      doc.sets ?? [],
      (sourceId) =>
        sourceId === WATERBODY_SOURCE
          ? waterbodyRaw
          : sourceId === STATEWIDE_SOURCE
            ? statewideRaw
            : undefined,
    );
  }

  for (const warning of warnings) console.warn(`warning: ${warning}`);

  if (failures.length > 0) {
    for (const failure of failures.slice(0, 25)) console.error(`error: ${failure}`);
    if (failures.length > 25) {
      console.error(`error: …and ${failures.length - 25} more`);
    }
    console.error(
      `\nFAIL: ${failures.length} issue(s); ${quotesMissing} missing quote(s) across ${quotesChecked} checked; ${numericClaimsUnexplained} unexplained numeric claim(s) across ${numericClaimsChecked} checked.`,
    );
    process.exit(1);
  }

  const statusSummary = includeDraft
    ? `${publishedSets} published + ${draftSets} draft sets`
    : `${publishedSets} published sets`;
  console.log(
    `OK: ${filesChecked} files, ${statusSummary}, ${quotesChecked} evidence quotes found in current raw snapshots, ${numericClaimsChecked} numeric claims consistent with fields.`,
  );
  if (warnings.length > 0) {
    console.log(
      `${warnings.length} snapshot warning(s). Re-fetch and update YAML before publishing if the page changed.`,
    );
  }
}

try {
  main();
} catch (error) {
  console.error(
    `error: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(2);
}
