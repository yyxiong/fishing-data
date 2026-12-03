import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_DIR = path.join(ROOT, "data");
export const RAW_DIR = path.join(ROOT, "raw");
export const DIST_DIR = path.join(ROOT, "dist");
export const FIXTURES_DIR = path.join(ROOT, "fixtures");

export function stateDir(code: string): string {
  return path.join(DATA_DIR, "states", code.toLowerCase());
}

export function rawStateDir(code: string): string {
  return path.join(RAW_DIR, code.toLowerCase());
}

export function distDataDir(): string {
  return path.join(DIST_DIR, "data");
}
