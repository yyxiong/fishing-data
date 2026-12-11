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
  source_id?: string;
}

interface Variant extends NumericVariant {
  id?: string;
  evidence?: Evidence[];
}

interface RegulationSet {
  id?: string;
  status?: string;
  source_id?: string;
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
const DATA_ROOT = path.join(ROOT, "data", "states");
const strictSnapshot = process.argv.includes("--strict-snapshot");
const includeDraft = process.argv.includes("--include-draft");
const stateArg = (() => {
  const index = process.argv.indexOf("--state");
  return index >= 0 ? process.argv[index + 1] : undefined;
})();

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

function stateDirs(): { dir: string; code: string }[] {
  const dirs = fs
    .readdirSync(DATA_ROOT)
    .filter((name) => fs.statSync(path.join(DATA_ROOT, name)).isDirectory())
    .filter((name) => fs.existsSync(path.join(DATA_ROOT, name, "state.yml")))
    .sort();
  const found = dirs.map((dir) => {
    const state = readYamlFile(path.join(DATA_ROOT, dir, "state.yml")) as { code: string };
    return { dir, code: state.code };
  });
  if (!stateArg) return found;
  const match = found.filter(
    (entry) => entry.dir === stateArg || entry.code.toLowerCase() === stateArg.toLowerCase(),
  );
  if (match.length === 0) {
    failures.push(`--state ${stateArg}: no data/states directory with a state.yml matches`);
  }
  return match;
}

function listWaterbodyFiles(stateDir: string): string[] {
  const dir = path.join(DATA_ROOT, stateDir, "waterbodies");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".yml") && name !== "index.yml" && name !== "map.yml")
    .sort()
    .map((name) => path.join(dir, name));
}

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
  fetchScript: string,
): void {
  if (!snapshot?.sha256) {
    failures.push(`${label}: missing snapshot.sha256`);
    return;
  }
  if (!fs.existsSync(rawFile)) {
    failures.push(
      `${label}: missing ${path.relative(ROOT, rawFile)}; run ${fetchScript}`,
    );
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
  fetchScript: string,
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
    const allEvidence = (set.variants ?? []).flatMap((variant) =>
      (variant.evidence ?? []).map((evidence) => ({ variant, evidence })),
    );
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
      const sourceId = evidence.source_id ?? set.source_id;
      const rawFile = rawForSource(sourceId);
      if (!rawFile) {
        failures.push(
          `${label} > ${set.id ?? "<set>"} > ${variant.id ?? "<variant>"}: no raw snapshot mapping for source_id ${sourceId ?? "<missing>"}`,
        );
        continue;
      }
      const text = sourceText(rawFile);
      if (text === undefined) {
        failures.push(
          `${label} > ${set.id ?? "<set>"} > ${variant.id ?? "<variant>"}: missing ${path.relative(ROOT, rawFile)}; run ${fetchScript}`,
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

function verifyState(dir: string, code: string): void {
  const DATA = path.join(DATA_ROOT, dir);
  const RAW = path.join(ROOT, "raw", dir);
  const fetchScript = `npm run fetch:${dir}`;
  const statewideFile = path.join(DATA, "statewide.yml");
  const hasStatewideFile = fs.existsSync(statewideFile);
  const statewide = hasStatewideFile
    ? (readYamlFile(statewideFile) as StatewideFile)
    : undefined;
  if (!hasStatewideFile) {
    warnings.push(
      `${dir}: missing ${path.relative(ROOT, statewideFile)}; checking waterbodies only`,
    );
  }

  const statewideSets = statewide?.sets ?? [];
  const statewideSource =
    statewideSets[0]?.source_id ??
    (code === "TX" ? "tx-tpwd-freshwater-bag-length-limits" : undefined);
  const statewideRaw =
    code === "TX"
      ? path.join(RAW, "statewide.html")
      : statewideSource
        ? path.join(RAW, `${statewideSource}.html`)
        : path.join(RAW, "statewide.html");

  if (statewide && statewideSets.length > 0) {
    filesChecked += 1;
    checkSnapshot(
      path.relative(ROOT, statewideFile),
      statewideRaw,
      statewide.snapshot,
      fetchScript,
    );

    const resolve = (sourceId: string | undefined): string | undefined => {
      if (!sourceId) return undefined;
      if (code === "TX") {
        if (sourceId === "tx-tpwd-freshwater-bag-length-limits") return statewideRaw;
        if (sourceId === "tx-tpwd-saltwater-bag-length-limits") {
          const saltwaterRaw = path.join(RAW, "tx-tpwd-saltwater-bag-length-limits.html");
          return fs.existsSync(saltwaterRaw) ? saltwaterRaw : undefined;
        }
        return undefined;
      }
      const candidate = path.join(RAW, `${sourceId}.html`);
      return fs.existsSync(candidate) ? candidate : undefined;
    };

    checkSets(
      path.relative(ROOT, statewideFile),
      statewideSets,
      resolve,
      fetchScript,
    );
  }

  for (const file of listWaterbodyFiles(dir)) {
    const doc = readYamlFile(file) as WaterbodyFile;
    const waterId = doc.waterbody?.official_water_id;
    if (!waterId) {
      failures.push(`${path.relative(ROOT, file)}: missing waterbody.official_water_id`);
      continue;
    }
    const waterbodySource = doc.sets?.[0]?.source_id;
    const waterbodyRaw =
      code === "TX"
        ? path.join(RAW, "waterbodies", `${waterId}.html`)
        : waterbodySource
          ? path.join(RAW, `${waterbodySource}.html`)
          : path.join(RAW, "statewide.html");

    filesChecked += 1;
    checkSnapshot(path.relative(ROOT, file), waterbodyRaw, doc.snapshot, fetchScript);

    const resolveWaterbody = (sourceId: string | undefined): string | undefined => {
      if (!sourceId) return undefined;
      if (code === "TX") {
        if (sourceId === "tx-tpwd-waterbody") return waterbodyRaw;
        if (sourceId === "tx-tpwd-freshwater-bag-length-limits") return statewideRaw;
        return undefined;
      }
      if (sourceId === waterbodySource) return waterbodyRaw;
      const candidate = path.join(RAW, `${sourceId}.html`);
      return fs.existsSync(candidate) ? candidate : undefined;
    };

    checkSets(path.relative(ROOT, file), doc.sets ?? [], resolveWaterbody, fetchScript);
  }
}

function main(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    console.error(
      `Run this script from the fishing-data repository root. Missing ${path.relative(ROOT, DATA_ROOT)}.`,
    );
    process.exit(2);
  }

  for (const { dir, code } of stateDirs()) verifyState(dir, code);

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
