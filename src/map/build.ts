import fs from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { listFiles, readText, readYaml, writeYaml } from "../io";
import { DATA_DIR, stateDir } from "../paths";
import {
  speciesFileSchema,
  topLakesFileSchema,
  waterbodyIndexFileSchema,
  waterbodyMapFileSchema,
  type StockingRecord,
  type WaterbodyMapEntry,
} from "../schema";
import { normalizeSpace } from "../util";
import { MAP_DATA_DIR, MAP_OUTPUT, SOURCE_IDS, rawPath } from "./config";
import type { RawBoatRamps, RawExtent, RawHabitat, RawLakes, StockingMeta } from "./raw-types";
import {
  attractorKind,
  insideBounds,
  parseHabitatCsv,
  parseStockingHtml,
  type HabitatRow,
} from "./parse";
import { stockingSpeciesMapSchema, type StockingSpeciesMap } from "./schema";

export interface SkippedPoint {
  source: "access" | "attractor";
  label: string;
  lat: number;
  lon: number;
  reason: "outside_bounds" | "duplicate_point";
}

export interface ExcludedAccess {
  label: string;
  tpwaid: string;
  access_type: string;
}

export interface LakeStats {
  id: string;
  tier: string;
  ramps: number;
  attractors: number;
  stocking: number;
  skippedPoints: number;
  skippedDetails: SkippedPoint[];
  excludedAccess: ExcludedAccess[];
  unmatchedRamps: string[];
  unmatchedHabitat: string[];
  stockingStatus: "ok" | "missing" | "unmapped-species";
  stockingDetail?: string;
}

export interface MapBuildResult {
  file: ReturnType<typeof waterbodyMapFileSchema.parse>;
  stats: LakeStats[];
}

function readJson<T>(file: string): T {
  return JSON.parse(readText(file)) as T;
}

function requireFile(file: string): string {
  if (!fs.existsSync(file)) {
    throw new Error(`Missing ${file}; run npm run map:fetch first`);
  }
  return file;
}

function loadHabitat(): { rows: HabitatRow[]; fetchedAt: string } {
  const meta = readJson<RawHabitat>(requireFile(rawPath("habitat.json")));
  const zip = fs.readFileSync(requireFile(rawPath(meta.zip_file)));
  const entries = unzipSync(new Uint8Array(zip));
  const csvName = Object.keys(entries).find((name) => name.toLowerCase().endsWith(".csv"));
  if (!csvName) throw new Error("habitat zip has no CSV");
  const text = Buffer.from(entries[csvName]).toString("utf8");
  return { rows: parseHabitatCsv(text), fetchedAt: meta.fetched_at };
}

function verifiedFrom(fetchedAt: string, by: string) {
  return { at: fetchedAt.slice(0, 10), by };
}

function stockingSourceLabel(meta: StockingMeta): string {
  const stamp = meta.snapshot_url?.match(/\/web\/(\d{4})(\d{2})(\d{2})/);
  return stamp
    ? `TPWD stocking history (Wayback snapshot ${stamp[1]}-${stamp[2]}-${stamp[3]})`
    : "TPWD stocking history (Wayback snapshot)";
}

function buildStocking(
  meta: StockingMeta | undefined,
  speciesMap: StockingSpeciesMap,
  speciesIds: Set<string>,
  currentYear: number,
): { records: StockingRecord[]; status: LakeStats["stockingStatus"]; detail?: string } {
  if (!meta?.file) return { records: [], status: "missing", detail: meta?.error };
  const lookup = new Map(speciesMap.species.map((entry) => [entry.tpwd, entry.species_id]));
  const html = readText(rawPath(meta.file));
  const rows = parseStockingHtml(html);
  if (rows.length === 0) return { records: [], status: "missing", detail: "empty stocking table" };

  const aggregated = new Map<string, StockingRecord>();
  const unmapped = new Set<string>();
  for (const row of rows) {
    const speciesId = lookup.get(row.species);
    if (!speciesId) {
      unmapped.add(row.species);
      continue;
    }
    if (!speciesIds.has(speciesId)) {
      throw new Error(`stocking species map points at unknown species ${speciesId}`);
    }
    if (row.year > currentYear) continue;
    const size = row.size || undefined;
    const key = `${speciesId}|${row.year}|${size ?? ""}`;
    const existing = aggregated.get(key);
    if (existing) {
      if (existing.count != null && row.count != null) existing.count += row.count;
    } else {
      aggregated.set(key, {
        species_id: speciesId,
        year: row.year,
        ...(size ? { size } : {}),
        ...(row.count != null ? { count: row.count } : {}),
        source_id: SOURCE_IDS.stocking,
        verified: verifiedFrom(meta.fetched_at, stockingSourceLabel(meta)),
      });
    }
  }

  const records = [...aggregated.values()].sort(
    (a, b) => b.year - a.year || a.species_id.localeCompare(b.species_id),
  );

  if (unmapped.size > 0) {
    return {
      records,
      status: "unmapped-species",
      detail: `unmapped TPWD labels: ${[...unmapped].sort().join(", ")}`,
    };
  }
  return { records, status: "ok" };
}

export function computeMap(): MapBuildResult {
  const manifest = readYaml(path.join(MAP_DATA_DIR, "top-lakes.yml"), topLakesFileSchema);
  const index = readYaml(
    path.join(stateDir("tx"), "waterbodies", "index.yml"),
    waterbodyIndexFileSchema,
  );
  const speciesMap = readYaml(
    path.join(MAP_DATA_DIR, "stocking-species.yml"),
    stockingSpeciesMapSchema,
  );
  const speciesIds = new Set<string>();
  for (const file of listFiles(path.join(DATA_DIR, "species"), ".yml")) {
    for (const species of readYaml(file, speciesFileSchema).species) speciesIds.add(species.id);
  }

  const ramps = readJson<RawBoatRamps>(requireFile(rawPath("boat-ramps.json")));
  const lakes = readJson<RawLakes>(requireFile(rawPath("lakes.json")));
  const habitat = loadHabitat();
  const stockingMeta = new Map<string, StockingMeta>();
  for (const meta of readJson<StockingMeta[]>(requireFile(rawPath("stocking.json")))) {
    stockingMeta.set(meta.water_id, meta);
  }

  const currentYear = new Date().getUTCFullYear();
  const stats: LakeStats[] = [];
  const entries: WaterbodyMapEntry[] = [];

  for (const selected of manifest.waterbodies) {
    const meta = index.waterbodies.find((item) => item.id === selected.id);
    if (!meta) throw new Error(`top-lakes entry ${selected.id} is not in index.yml`);
    const lake = lakes.lakes.find((item) => item.name === selected.lake_name);
    if (!lake) throw new Error(`TPWD lakes layer has no ${selected.lake_name}`);
    const extent = readJson<RawExtent>(
      requireFile(rawPath("lake-extents", `${slug(selected.lake_name)}.json`)),
    );

    const geo = {
      center: { lat: lake.lat, lon: lake.lon },
      bounds: { north: extent.north, south: extent.south, east: extent.east, west: extent.west },
      source_id: SOURCE_IDS.lakes,
      verified: verifiedFrom(extent.fetched_at, "TPWD Lakes feature service (automated)"),
    };

    const rampSet = new Set(selected.ramp_names.map(normalizeSpace));
    const labelledRamps = ramps.records.filter((record) =>
      rampSet.has(normalizeSpace(record.AccessTypeDescription)),
    );
    const matchedRamps = labelledRamps.filter((record) => record.AccessType === "Lake/Reservoir");
    const excludedAccess = labelledRamps
      .filter((record) => record.AccessType !== "Lake/Reservoir")
      .map((record) => ({
        label: record.AccessTypeDescription,
        tpwaid: record.TPWAID,
        access_type: record.AccessType,
      }));
    const matchedLabels = new Set(matchedRamps.map((record) => normalizeSpace(record.AccessTypeDescription)));
    const unmatchedRamps = selected.ramp_names.filter((name) => !matchedLabels.has(normalizeSpace(name)));

    const seen = new Set<string>();
    const skippedDetails: SkippedPoint[] = [];
    const accessPoints: NonNullable<WaterbodyMapEntry["access_points"]> = [];
    for (const record of matchedRamps) {
      const point = { lat: record.Latitude, lon: record.Longitude };
      const label = `boat ramp ${record.TPWAID} (${record.AccessTypeDescription})`;
      if (!insideBounds(point, extent)) {
        skippedDetails.push({ source: "access", label, ...point, reason: "outside_bounds" });
        continue;
      }
      const key = `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
      if (seen.has(key)) {
        skippedDetails.push({ source: "access", label, ...point, reason: "duplicate_point" });
        continue;
      }
      seen.add(key);
      accessPoints.push({
        name: `Public boat ramp (TPWD ${record.TPWAID || "site"})`,
        kind: "boat_ramp",
        lat: point.lat,
        lon: point.lon,
        source_id: SOURCE_IDS.ramps,
        verified: verifiedFrom(ramps.fetched_at, "TPWD Public Boat Ramps (automated)"),
      });
    }
    accessPoints.sort((a, b) => a.name.localeCompare(b.name) || a.lat - b.lat);

    const habitatSet = new Set((selected.habitat_names ?? []).map(normalizeSpace));
    const matchedHabitat = habitat.rows.filter((row) => habitatSet.has(row.waterbody));
    const matchedHabitatLabels = new Set(matchedHabitat.map((row) => row.waterbody));
    const unmatchedHabitat = (selected.habitat_names ?? []).filter(
      (name) => !matchedHabitatLabels.has(normalizeSpace(name)),
    );
    const attractors: NonNullable<WaterbodyMapEntry["attractors"]> = [];
    for (const row of matchedHabitat) {
      const point = { lat: row.lat, lon: row.lon };
      const label = row.site ? `${row.typeDetail} (site ${row.site})` : row.typeDetail;
      if (!insideBounds(point, extent)) {
        skippedDetails.push({ source: "attractor", label, ...point, reason: "outside_bounds" });
        continue;
      }
      const key = `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
      if (seen.has(key)) {
        skippedDetails.push({ source: "attractor", label, ...point, reason: "duplicate_point" });
        continue;
      }
      seen.add(key);
      attractors.push({
        name: label,
        kind: attractorKind(row),
        lat: row.lat,
        lon: row.lon,
        ...(row.installed && /^\d{4}$/.test(row.installed)
          ? { note: `Installed ${row.installed}` }
          : {}),
        source_id: SOURCE_IDS.habitat,
        verified: verifiedFrom(habitat.fetchedAt, "TPWD Fish Habitat Structures (automated)"),
      });
    }
    attractors.sort((a, b) => a.name.localeCompare(b.name) || a.lat - b.lat);

    const stocking = buildStocking(
      stockingMeta.get(meta.official_water_id),
      speciesMap,
      speciesIds,
      currentYear,
    );

    const stockingNote =
      stocking.status === "missing"
        ? `Stocking history unavailable: ${stocking.detail ?? "no source"}.`
        : stocking.status === "unmapped-species"
          ? `Partial stocking history: ${stocking.detail ?? "unmapped labels omitted"}.`
          : undefined;

    const entry: WaterbodyMapEntry = {
      id: selected.id,
      geo,
      ...(accessPoints.length > 0 ? { access_points: accessPoints } : {}),
      ...(attractors.length > 0 ? { attractors } : {}),
      ...(stocking.records.length > 0 ? { stocking: stocking.records } : {}),
      ...(stockingNote ? { stocking_note: stockingNote } : {}),
    };
    entries.push(entry);
    stats.push({
      id: selected.id,
      tier: selected.tier,
      ramps: accessPoints.length,
      attractors: attractors.length,
      stocking: stocking.records.length,
      skippedPoints: skippedDetails.length,
      skippedDetails,
      excludedAccess,
      unmatchedRamps,
      unmatchedHabitat,
      stockingStatus: stocking.status,
      stockingDetail: stocking.detail,
    });
  }

  const file = waterbodyMapFileSchema.parse({ state: manifest.state, waterbodies: entries });
  return { file, stats };
}

export function buildMap(): MapBuildResult {
  const result = computeMap();
  writeYaml(MAP_OUTPUT, result.file);
  console.log(`Wrote ${MAP_OUTPUT} (${result.file.waterbodies.length} waterbodies)`);
  return result;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
