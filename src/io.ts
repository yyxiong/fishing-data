import fs from "node:fs";
import path from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import type { z } from "zod";

export function readText(file: string): string {
  return fs.readFileSync(file, "utf8");
}

export function readYamlRaw(file: string): unknown {
  return parseYaml(readText(file));
}

export function readYaml<T extends z.ZodTypeAny>(file: string, schema: T): z.infer<T> {
  const raw = readYamlRaw(file);
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  ${i.path.join(".") || "<root>"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid YAML in ${file}\n${issues}`);
  }
  return result.data;
}

export function writeYaml(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const body = stringifyYaml(value, { lineWidth: 0 });
  fs.writeFileSync(file, body, "utf8");
}

import { stableStringify } from "./util";

export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, stableStringify(value), "utf8");
}

export function writeText(file: string, value: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, value, "utf8");
}

export function exists(file: string): boolean {
  return fs.existsSync(file);
}

export function listDirs(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(dir, d.name))
    .sort();
}

export function listFiles(dir: string, suffix: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith(suffix))
    .map((d) => path.join(dir, d.name))
    .sort();
}
