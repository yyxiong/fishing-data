import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";
import { parse as parseYaml } from "yaml";

interface Feature {
  MDNRID: string;
  DNRName: string;
  LakeType: string;
  DPL: string;
  Tackle: string;
  FSeasonStart: string;
  FSeasonEnd: string;
  isActive: string;
  SpawningClosure?: string;
  text: string;
  [field: string]: string | undefined;
}

interface Evidence {
  quote?: string;
  locator?: string;
}

interface Variant {
  id?: string;
  conditions?: { date_window?: string; note?: string; decision_impact?: string };
  size?: { min?: number; unit?: string };
  bag?: { daily?: number; possession?: number; note?: string };
  notes?: string;
  evidence?: Evidence[];
}

interface Set {
  id?: string;
  state?: string;
  scope?: string;
  waterbody_id?: string;
  species_id?: string;
  species_group?: string;
  source_id?: string;
  status?: string;
  effective?: { from?: string; to?: string };
  variants?: Variant[];
}

interface WaterbodyDoc {
  waterbody?: { id?: string; state?: string; name?: string; official_water_id?: string };
  snapshot?: { sha256?: string };
  sets?: Set[];
}

const ROOT = process.cwd();
const RAW = path.join(ROOT, "raw", "mi", "mi-dnr-trout-lake-regs.html");
const DATA = path.join(ROOT, "data", "states", "mi");
const SOURCE_ID = "mi-dnr-trout-lake-regs";
const OPEN = "2026-04-25..2026-10-31";
const EFFECTIVE = { from: "2026-04-01", to: "2027-03-31" };
const SPECIES = [
  ["BKT", "brook-trout"],
  ["BNT", "brown-trout"],
  ["RBT", "rainbow-trout"],
  ["SPL", "splake"],
  ["LKT", "lake-trout"],
  ["CHS", "coho-salmon"],
  ["CNS", "chinook-salmon"],
  ["PKS", "pink-salmon"],
  ["ALS", "atlantic-salmon"],
] as const;
const SPECIES_BY_ID = new Map(SPECIES.map(([field, id]) => [id, field]));
const failures: string[] = [];

function fail(message: string): void {
  failures.push(message);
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

function parseFeatures(html: string): Feature[] {
  const $ = cheerio.load(html);
  const features: Feature[] = [];
  $("table.ftrTable").each((_, table) => {
    const record: Record<string, string> = {};
    $(table)
      .find("tr")
      .each((__, row) => {
        const cells = $(row).find("td,th");
        if (cells.length < 2) return;
        const key = $(cells[0]).text().trim().replace(/:$/, "");
        const value = $(cells[1]).text().trim();
        record[key] = value;
      });
    if (!record.MDNRID) return;
    const text = Object.entries(record)
      .map(([key, value]) => `${key}:${value}`)
      .join(" ");
    features.push({ ...record, text } as Feature);
  });
  return features;
}

function expectedSpecies(type: string): string[] {
  if (type === "Type D") return SPECIES.slice(0, 5).map(([, id]) => id);
  if (type === "Type E") return [...SPECIES.slice(0, 5).map(([, id]) => id), "atlantic-salmon"];
  return SPECIES.map(([, id]) => id);
}

function expectedDaily(type: string, field: string): number {
  if (type === "Type A") return 5;
  if (type === "Type D") return 1;
  if (type === "Type E") return 3;
  if (type === "Type F") return field === "CHS" || field === "CNS" ? 5 : 3;
  return field === "LKT" ? 1 : 5;
}

function checkEvidence(label: string, variant: Variant, feature: Feature, featureText: string): void {
  const evidence = variant.evidence ?? [];
  if (evidence.length === 0) {
    fail(`${label}: ${variant.id ?? "<variant>"} has no evidence`);
    return;
  }
  for (const entry of evidence) {
    const quote = entry.quote?.trim();
    if (!quote) {
      fail(`${label}: ${variant.id ?? "<variant>"} has an empty quote`);
      continue;
    }
    if (!featureText.includes(normalize(quote))) {
      fail(
        `${label}: ${variant.id ?? "<variant>"} quote is not in ${feature.MDNRID} feature: ${quote.slice(0, 120)}`,
      );
    }
  }
}

function verifyWaterbody(file: string, features: Map<string, Feature[]>): void {
  const label = path.relative(ROOT, file);
  const doc = parseYaml(fs.readFileSync(file, "utf8")) as WaterbodyDoc;
  const id = doc.waterbody?.official_water_id;
  if (!id) {
    fail(`${label}: missing official_water_id`);
    return;
  }
  if (doc.waterbody?.state !== "MI") fail(`${label}: waterbody.state must be MI`);
  const matches = features.get(id) ?? [];
  const active = matches.filter((feature) => feature.isActive === "1");
  if (active.length !== 1) {
    fail(`${label}: expected exactly 1 active record for ${id}, found ${active.length}`);
    return;
  }
  const feature = active[0];
  const featureText = normalize(feature.text);
  if (feature.DNRName !== doc.waterbody?.name) {
    fail(`${label}: name mismatch (${feature.DNRName} vs ${doc.waterbody?.name})`);
  }
  if (feature.SpawningClosure) {
    fail(`${label}: unexpected SpawningClosure "${feature.SpawningClosure}" requires manual review`);
  }
  if (!doc.snapshot?.sha256) fail(`${label}: missing snapshot.sha256`);
  const actualHash = crypto
    .createHash("sha256")
    .update(fs.readFileSync(RAW))
    .digest("hex");
  if (doc.snapshot?.sha256 && doc.snapshot.sha256 !== actualHash) {
    fail(`${label}: snapshot hash does not match raw/mi snapshot`);
  }

  const type = feature.LakeType;
  const expected = expectedSpecies(type).sort();
  const actual = (doc.sets ?? []).map((set) => set.species_id ?? "").sort();
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    fail(`${label}: modeled species mismatch for ${type}; expected ${expected.join(", ")}, got ${actual.join(", ")}`);
  }

  const openSeason = type === "Type A" || type === "Type D" || type === "Special";
  for (const set of doc.sets ?? []) {
    const setLabel = `${label} > ${set.id ?? "<set>"}`;
    if (set.source_id !== SOURCE_ID) fail(`${setLabel}: wrong source_id`);
    if (set.status !== "published") fail(`${setLabel}: must be published`);
    if (set.scope !== "waterbody" || set.waterbody_id !== doc.waterbody?.id) {
      fail(`${setLabel}: wrong scope or waterbody_id`);
    }
    if (set.effective?.from !== EFFECTIVE.from || set.effective?.to !== EFFECTIVE.to) {
      fail(`${setLabel}: wrong effective window`);
    }
    const field = SPECIES_BY_ID.get(set.species_id ?? "");
    if (!field) {
      fail(`${setLabel}: unknown species_id ${set.species_id}`);
      continue;
    }
    const variants = set.variants ?? [];
    const expectedVariants = openSeason ? 2 : 1;
    if (variants.length !== expectedVariants) {
      fail(`${setLabel}: expected ${expectedVariants} variant(s), got ${variants.length}`);
    }
    const harvest = variants[0];
    if (!harvest) continue;
    if (harvest.conditions?.date_window !== (openSeason ? OPEN : "year_round")) {
      fail(`${setLabel}: wrong season window ${harvest.conditions?.date_window}`);
    }
    if (harvest.conditions?.note !== feature.Tackle) {
      fail(`${setLabel}: tackle note does not match the source`);
    }
    if (harvest.conditions?.decision_impact !== "advisory") {
      fail(`${setLabel}: tackle condition must be advisory`);
    }
    const expectedMin = Number(feature[field]);
    if (harvest.size?.min !== expectedMin || harvest.size?.unit !== "in") {
      fail(`${setLabel}: expected ${field} minimum ${expectedMin} in, got ${JSON.stringify(harvest.size)}`);
    }
    const daily = expectedDaily(type, field);
    if (harvest.bag?.daily !== daily) {
      fail(`${setLabel}: expected daily ${daily}, got ${harvest.bag?.daily}`);
    }
    if (harvest.bag?.possession !== daily) {
      fail(`${setLabel}: expected possession ${daily}, got ${harvest.bag?.possession}`);
    }
    checkEvidence(setLabel, harvest, feature, featureText);

    if (openSeason) {
      const closed = variants[1];
      if (!closed) continue;
      if (closed.conditions?.date_window !== "year_round") {
        fail(`${setLabel}: closed variant must use year_round`);
      }
      if (closed.bag?.daily !== 0 || closed.bag?.possession !== 0) {
        fail(`${setLabel}: closed variant must carry a zero bag`);
      }
      if (!closed.notes) fail(`${setLabel}: closed variant needs a note`);
      checkEvidence(setLabel, closed, feature, featureText);
    }
  }
}

function main(): void {
  if (!fs.existsSync(RAW)) {
    fail(`missing ${path.relative(ROOT, RAW)}; run npm run fetch:mi`);
  } else {
    const features = parseFeatures(fs.readFileSync(RAW, "utf8"));
    const byId = new Map<string, Feature[]>();
    for (const feature of features) {
      const list = byId.get(feature.MDNRID) ?? [];
      list.push(feature);
      byId.set(feature.MDNRID, list);
    }
    const files = fs
      .readdirSync(path.join(DATA, "waterbodies"))
      .filter((name) => name.endsWith(".yml"))
      .sort()
      .map((name) => path.join(DATA, "waterbodies", name));
    if (files.length !== 10) fail(`expected 10 Michigan waterbody files, found ${files.length}`);
    for (const file of files) verifyWaterbody(file, byId);
  }

  if (failures.length > 0) {
    for (const failure of failures) console.error(`error: ${failure}`);
    console.error(`\nFAIL: ${failures.length} Michigan verification issue(s).`);
    process.exit(1);
  }
  console.log("OK: 10 Michigan lakes match the official ArcGIS feature tables.");
}

try {
  main();
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(2);
}
