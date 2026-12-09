import path from "node:path";
import { DATA_DIR, RAW_DIR } from "../paths";

export const MAP_DATA_DIR = path.join(DATA_DIR, "states", "tx", "map");
export const MAP_RAW_DIR = path.join(RAW_DIR, "tx", "map");
export const MAP_OUTPUT = path.join(DATA_DIR, "states", "tx", "waterbodies", "map.yml");

export const BOAT_RAMPS_URL =
  "https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services/BoatRamps_Public/FeatureServer/0";
export const LAKES_URL =
  "https://services1.arcgis.com/1mtXwieMId59thmg/arcgis/rest/services/Lakes/FeatureServer/0";
export const HABITAT_ZIP_URL =
  "https://tpwd.texas.gov/fishboat/fish/recreational/lakes/media/Habitat_Structures_Data_Download.zip";

export const SOURCE_IDS = {
  lakes: "tx-tpwd-lakes",
  ramps: "tx-tpwd-boat-ramps",
  habitat: "tx-tpwd-fish-habitat",
  stocking: "tx-tpwd-stocking-history",
} as const;

export function stockingUrl(waterId: string): string {
  return `https://tpwd.texas.gov/fishboat/fish/action/stock_bywater.php?WB_code=${waterId}`;
}

export function availabilityUrl(url: string): string {
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(
    now.getUTCDate(),
  ).padStart(2, "0")}`;
  return `https://archive.org/wayback/available?timestamp=${stamp}&url=${encodeURIComponent(url)}`;
}

export function rawPath(...parts: string[]): string {
  return path.join(MAP_RAW_DIR, ...parts);
}
