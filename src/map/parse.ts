import * as cheerio from "cheerio";
import { normalizeSpace } from "../util";
import type { RawExtent } from "./raw-types";

export const POINT_TOLERANCE = 0.02;

export interface HabitatRow {
  site: string;
  typeGeneral: string;
  typeDetail: string;
  lat: number;
  lon: number;
  waterbody: string;
  installed: string;
}

export interface StockingRow {
  species: string;
  year: number;
  count?: number;
  size?: string;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function parseHabitatCsv(text: string): HabitatRow[] {
  const table = parseCsv(text.replace(/^\uFEFF/, ""));
  const header = table.shift() ?? [];
  const index = new Map(header.map((name, position) => [name.trim(), position]));
  const column = (row: string[], name: string) => row[index.get(name) ?? -1] ?? "";
  const rows: HabitatRow[] = [];
  for (const row of table) {
    if (row.length === 0 || !row.some((value) => value.trim().length > 0)) continue;
    const lat = Number(column(row, "LatDD"));
    const lon = Number(column(row, "LongDD"));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    rows.push({
      site: normalizeSpace(column(row, "Site")),
      typeGeneral: normalizeSpace(column(row, "Type_General")),
      typeDetail: normalizeSpace(column(row, "Type_Detail")),
      lat,
      lon,
      waterbody: normalizeSpace(column(row, "Waterbody")),
      installed: normalizeSpace(column(row, "Installed")),
    });
  }
  return rows;
}

function normalizeSizeLabel(value: string): string {
  return normalizeSpace(value)
    .toLowerCase()
    .replace(/(^|\s)([a-z])/g, (_, space: string, letter: string) => `${space}${letter.toUpperCase()}`);
}

export function parseStockingHtml(html: string): StockingRow[] {
  const $ = cheerio.load(html);
  const rows: StockingRow[] = [];
  $("table tbody tr").each((_, element) => {
    const cells = $(element)
      .find("td")
      .map((__, cell) => normalizeSpace($(cell).text()))
      .get();
    if (cells.length < 3) return;
    const species = cells[0];
    const year = Number(cells[1]);
    if (!species || !Number.isInteger(year)) return;
    const countText = cells[2].replace(/,/g, "");
    const count = countText ? Number(countText) : undefined;
    rows.push({
      species,
      year,
      count: Number.isFinite(count) ? count : undefined,
      size: normalizeSizeLabel(cells[3] ?? "") || undefined,
    });
  });
  return rows;
}

export function attractorKind(row: HabitatRow): "brush_pile" | "reef" | "other" {
  const value = `${row.typeGeneral} ${row.typeDetail}`.toLowerCase();
  const artificial = /(artificial|pvc|pipe|mossback|fishiding|cube)/.test(value);
  if (!artificial && /(reef|reefball|concrete|stone|gravel|rubble|cinder|block)/.test(value)) {
    return "reef";
  }
  if (!artificial && /(brush|cedar|timber|juniper|bamboo|pallet|crib|stake|bundle|christmas tree)/.test(value)) {
    return "brush_pile";
  }
  return "other";
}

export function insideBounds(point: { lat: number; lon: number }, extent: RawExtent): boolean {
  return (
    point.lat >= extent.south - POINT_TOLERANCE &&
    point.lat <= extent.north + POINT_TOLERANCE &&
    point.lon >= extent.west - POINT_TOLERANCE &&
    point.lon <= extent.east + POINT_TOLERANCE
  );
}
