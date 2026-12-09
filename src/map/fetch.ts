import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import { readYaml, writeJson, writeText } from "../io";
import { topLakesFileSchema, waterbodyIndexFileSchema } from "../schema";
import { sha256 } from "../util";
import {
  BOAT_RAMPS_URL,
  HABITAT_ZIP_URL,
  LAKES_URL,
  MAP_DATA_DIR,
  availabilityUrl,
  rawPath,
  stockingUrl,
} from "./config";
import type {
  BoatRampRecord,
  LakeCentroid,
  RawBoatRamps,
  RawExtent,
  RawHabitat,
  RawLakes,
  StockingMeta,
} from "./raw-types";

const USER_AGENT = "fishing-data/0.1 (+https://github.com/yyxiong/fishing-data)";
const MIN_INTERVAL_MS = 1500;
let lastRequestAt = 0;

async function throttle(): Promise<void> {
  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequestAt = Date.now();
}

async function request(
  url: string,
  options: {
    retries?: number;
    timeoutMs?: number;
    accept?: string;
    redirect?: "follow" | "manual";
    intervalMs?: number;
  } = {},
): Promise<{ body: Buffer; url: string; content_type: string; status: number; location?: string }> {
  const retries = options.retries ?? 3;
  const timeoutMs = options.timeoutMs ?? 45_000;
  const intervalMs = options.intervalMs ?? MIN_INTERVAL_MS;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (intervalMs > MIN_INTERVAL_MS) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
    } else {
      await throttle();
    }
    try {
      const response = await fetch(url, {
        headers: { "user-agent": USER_AGENT, accept: options.accept ?? "*/*" },
        redirect: options.redirect ?? "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status >= 400) throw new Error(`HTTP ${response.status} for ${url}`);
      if (options.redirect === "manual" && response.status >= 300) {
        return {
          body: Buffer.alloc(0),
          url: response.url || url,
          content_type: response.headers.get("content-type") ?? "",
          status: response.status,
          location: response.headers.get("location") ?? undefined,
        };
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      return {
        body: Buffer.from(await response.arrayBuffer()),
        url: response.url || url,
        content_type: response.headers.get("content-type") ?? "",
        status: response.status,
      };
    } catch (err) {
      lastError = err;
      if (attempt === retries) break;
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function requestJson<T>(url: string): Promise<T> {
  const result = await request(url, { accept: "application/json" });
  return JSON.parse(result.body.toString("utf8")) as T;
}

// web.archive.org answers undici/fetch with 429 while serving node:https and curl,
// so snapshot downloads use the classic client instead of the shared fetch path.
function downloadHtml(
  url: string,
  options: { timeoutMs?: number; redirects?: number } = {},
): Promise<{ body: Buffer; url: string; status: number }> {
  const timeoutMs = options.timeoutMs ?? 45_000;
  const redirects = options.redirects ?? 0;
  if (redirects > 5) return Promise.reject(new Error(`Too many redirects for ${url}`));
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml",
          "accept-encoding": "identity",
          connection: "close",
        },
        timeout: timeoutMs,
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        if (status >= 300 && status < 400 && location) {
          response.resume();
          downloadHtml(new URL(location, url).toString(), {
            timeoutMs,
            redirects: redirects + 1,
          }).then(resolve, reject);
          return;
        }
        if (status >= 400) {
          response.resume();
          reject(new Error(`HTTP ${status} for ${url}`));
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        response.on("end", () => resolve({ body: Buffer.concat(chunks), url, status }));
        response.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error(`Timed out after ${timeoutMs}ms for ${url}`)));
    req.on("error", reject);
  });
}

function arcgisQuery(base: string, params: Record<string, string>): string {
  const query = new URLSearchParams({ f: "json", ...params });
  return `${base}/query?${query}`;
}

interface ArcgisFeature {
  attributes: Record<string, unknown>;
  centroid?: { x: number; y: number };
}

interface ArcgisResponse {
  features?: ArcgisFeature[];
  exceededTransferLimit?: boolean;
  error?: { message: string };
}

async function fetchBoatRamps(): Promise<RawBoatRamps> {
  const records: BoatRampRecord[] = [];
  let offset = 0;
  const pageSize = 1000;
  let sourceUrl = BOAT_RAMPS_URL;
  let fetchedAt = new Date().toISOString();

  for (;;) {
    const url = arcgisQuery(BOAT_RAMPS_URL, {
      where: "1=1",
      outFields: "TPWAID,AccessType,AccessTypeDescription,Latitude,Longitude",
      returnGeometry: "false",
      orderByFields: "OBJECTID",
      resultOffset: String(offset),
      resultRecordCount: String(pageSize),
    });
    const page = await requestJson<ArcgisResponse>(url);
    if (page.error) throw new Error(`Boat ramps query failed: ${page.error.message}`);
    sourceUrl = BOAT_RAMPS_URL;
    fetchedAt = new Date().toISOString();
    for (const feature of page.features ?? []) {
      const attributes = feature.attributes;
      const lat = Number(attributes.Latitude);
      const lon = Number(attributes.Longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      records.push({
        TPWAID: String(attributes.TPWAID ?? ""),
        AccessType: String(attributes.AccessType ?? ""),
        AccessTypeDescription: String(attributes.AccessTypeDescription ?? ""),
        Latitude: lat,
        Longitude: lon,
      });
    }
    if (!page.exceededTransferLimit) break;
    offset += pageSize;
  }

  const raw: RawBoatRamps = { source_url: sourceUrl, fetched_at: fetchedAt, records };
  writeJson(rawPath("boat-ramps.json"), raw);
  return raw;
}

async function fetchLakes(): Promise<RawLakes> {
  const url = arcgisQuery(LAKES_URL, {
    where: "1=1",
    outFields: "Name,AcresCalc",
    returnGeometry: "false",
    returnCentroid: "true",
    outSR: "4326",
    resultRecordCount: "2000",
  });
  const response = await requestJson<ArcgisResponse>(url);
  if (response.error) throw new Error(`Lakes query failed: ${response.error.message}`);
  const lakes: LakeCentroid[] = [];
  for (const feature of response.features ?? []) {
    const name = String(feature.attributes.Name ?? "");
    const centroid = feature.centroid;
    if (!name || !centroid) continue;
    lakes.push({
      name,
      acres: Number(feature.attributes.AcresCalc ?? 0),
      lat: centroid.y,
      lon: centroid.x,
    });
  }
  const raw: RawLakes = {
    source_url: LAKES_URL,
    fetched_at: new Date().toISOString(),
    lakes,
  };
  writeJson(rawPath("lakes.json"), raw);
  return raw;
}

interface ArcgisExtentResponse {
  extent?: { xmin: number; ymin: number; xmax: number; ymax: number };
  error?: { message: string };
}

async function fetchExtent(lakeName: string): Promise<RawExtent> {
  const escaped = lakeName.replace(/'/g, "''");
  const url = arcgisQuery(LAKES_URL, {
    where: `Name='${escaped}'`,
    returnExtentOnly: "true",
    outSR: "4326",
  });
  const response = await requestJson<ArcgisExtentResponse>(url);
  if (response.error) throw new Error(`Extent query failed for ${lakeName}: ${response.error.message}`);
  if (!response.extent) throw new Error(`No extent returned for ${lakeName}`);
  const { xmin, ymin, xmax, ymax } = response.extent;
  const raw: RawExtent = {
    source_url: LAKES_URL,
    fetched_at: new Date().toISOString(),
    north: ymax,
    south: ymin,
    east: xmax,
    west: xmin,
  };
  writeJson(rawPath("lake-extents", `${slug(lakeName)}.json`), raw);
  return raw;
}

async function fetchHabitat(): Promise<RawHabitat> {
  const result = await request(HABITAT_ZIP_URL);
  const zipFile = rawPath("habitat-structures.zip");
  fs.mkdirSync(path.dirname(zipFile), { recursive: true });
  fs.writeFileSync(zipFile, result.body);
  const raw: RawHabitat = {
    source_url: result.url,
    fetched_at: new Date().toISOString(),
    sha256: sha256(result.body),
    zip_file: "habitat-structures.zip",
  };
  writeJson(rawPath("habitat.json"), raw);
  return raw;
}

function hasStockingTable(html: string): boolean {
  return /Stocking History for\s+.+?<\/h1>/i.test(html) && /<table/i.test(html);
}

interface AvailabilityResponse {
  archived_snapshots?: {
    closest?: { status: string; available: boolean; url: string; timestamp: string };
  };
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchStocking(waterId: string): Promise<StockingMeta> {
  const sourceUrl = stockingUrl(waterId);
  const meta: StockingMeta = {
    water_id: waterId,
    source_url: sourceUrl,
    fetched_at: new Date().toISOString(),
  };

  try {
    const availability = await requestJson<AvailabilityResponse>(availabilityUrl(sourceUrl));
    const closest = availability.archived_snapshots?.closest;
    if (!closest?.available || closest.status !== "200") {
      meta.error = "Wayback has no available snapshot";
      return meta;
    }
    const snapshotUrl = `https://web.archive.org/web/${closest.timestamp}id_/${sourceUrl}`;
    let html: string | undefined;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const result = await downloadHtml(snapshotUrl);
        html = result.body.toString("utf8");
        meta.snapshot_url = result.url;
        break;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (!message.includes("429")) throw err;
        await sleep(20_000);
      }
    }
    if (html == null) {
      meta.error = "Wayback rate limited the snapshot request";
      return meta;
    }
    if (!hasStockingTable(html)) {
      meta.error = "snapshot has no stocking table";
      return meta;
    }
    const relative = path.join("stocking", `${waterId}.html`);
    writeText(rawPath(relative), html);
    meta.sha256 = sha256(html);
    meta.file = relative;
    meta.fetched_at = new Date().toISOString();
  } catch (err) {
    meta.error = err instanceof Error ? err.message : String(err);
  }
  return meta;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function fetchStockingRaw(): Promise<StockingMeta[]> {
  const manifest = readYaml(path.join(MAP_DATA_DIR, "top-lakes.yml"), topLakesFileSchema);
  const index = readYaml(
    path.join(MAP_DATA_DIR, "..", "waterbodies", "index.yml"),
    waterbodyIndexFileSchema,
  );
  const stocking: StockingMeta[] = [];
  for (const [position, entry] of manifest.waterbodies.entries()) {
    if (position > 0) await sleep(8_000);
    const meta = index.waterbodies.find((item) => item.id === entry.id);
    if (!meta) throw new Error(`Unknown waterbody ${entry.id} in ${manifest.state}`);
    const result = await fetchStocking(meta.official_water_id);
    if (result.error) {
      console.warn(`stocking ${entry.id}: ${result.error}`);
    }
    stocking.push(result);
    console.log(`stocking ${entry.id} (${meta.official_water_id}): ${result.file ? "ok" : "missing"}`);
  }
  writeJson(rawPath("stocking.json"), stocking);
  return stocking;
}

export async function fetchMapRaw(): Promise<void> {
  const manifest = readYaml(path.join(MAP_DATA_DIR, "top-lakes.yml"), topLakesFileSchema);
  console.log(`Fetching map sources for ${manifest.waterbodies.length} top lakes`);
  await fetchBoatRamps();
  await fetchLakes();
  for (const entry of manifest.waterbodies) {
    await fetchExtent(entry.lake_name);
  }
  await fetchHabitat();
  await fetchStockingRaw();
  console.log(`Raw map sources written to ${rawPath()}`);
}
