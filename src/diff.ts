import type { Dataset } from "./load";
import type { RegulationSet } from "./schema";
import { stableStringify } from "./util";

export interface FieldChange {
  set_id: string;
  path: string;
  before: unknown;
  after: unknown;
}

export interface DatasetDiff {
  added: string[];
  removed: string[];
  changed: FieldChange[];
}

function setMap(ds: Dataset): Map<string, RegulationSet> {
  const map = new Map<string, RegulationSet>();
  for (const entry of ds.setEntries) map.set(entry.set.id, entry.set);
  return map;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function walk(
  before: unknown,
  after: unknown,
  path: string,
  setId: string,
  out: FieldChange[],
): void {
  if (stableStringify(before) === stableStringify(after)) return;

  if (Array.isArray(before) && Array.isArray(after)) {
    const keyed =
      before.every((item) => isRecord(item) && typeof item.id === "string") &&
      after.every((item) => isRecord(item) && typeof item.id === "string");
    if (keyed) {
      const beforeById = new Map(before.map((item) => [(item as { id: string }).id, item]));
      const afterById = new Map(after.map((item) => [(item as { id: string }).id, item]));
      const ids = new Set([...beforeById.keys(), ...afterById.keys()]);
      for (const id of [...ids].sort()) {
        walk(beforeById.get(id), afterById.get(id), `${path}[${id}]`, setId, out);
      }
      return;
    }
    if (before.length === after.length) {
      for (let i = 0; i < before.length; i += 1) {
        walk(before[i], after[i], `${path}[${i}]`, setId, out);
      }
      return;
    }
    out.push({ set_id: setId, path, before, after });
    return;
  }

  if (isRecord(before) && isRecord(after)) {
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of [...keys].sort()) {
      if (key === "verified") continue;
      const nextPath = path ? `${path}.${key}` : key;
      walk(before[key], after[key], nextPath, setId, out);
    }
    return;
  }

  out.push({ set_id: setId, path: path || "<root>", before, after });
}

export function diffDatasets(base: Dataset, current: Dataset): DatasetDiff {
  const before = setMap(base);
  const after = setMap(current);
  const added = [...after.keys()].filter((id) => !before.has(id)).sort();
  const removed = [...before.keys()].filter((id) => !after.has(id)).sort();
  const changed: FieldChange[] = [];

  for (const id of [...before.keys()].filter((key) => after.has(key)).sort()) {
    walk(before.get(id), after.get(id), "", id, changed);
  }

  return { added, removed, changed };
}

function show(value: unknown): string {
  const text = value === undefined ? "(missing)" : JSON.stringify(value);
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

export function formatDiff(diff: DatasetDiff): string[] {
  const lines: string[] = [];
  for (const id of diff.added) lines.push(`+ ${id}`);
  for (const id of diff.removed) lines.push(`- ${id}`);
  for (const change of diff.changed) {
    lines.push(`~ ${change.set_id} ${change.path}: ${show(change.before)} -> ${show(change.after)}`);
  }
  if (lines.length === 0) lines.push("no changes");
  return lines;
}
