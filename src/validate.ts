import type { Dataset } from "./load";

export interface Issue {
  level: "error" | "warning";
  file?: string;
  path: string;
  message: string;
}

export function validateDataset(ds: Dataset): Issue[] {
  const issues: Issue[] = [];
  const error = (path: string, message: string, file?: string) =>
    issues.push({ level: "error", path, message, file });
  const warn = (path: string, message: string, file?: string) =>
    issues.push({ level: "warning", path, message, file });

  const seenSetIds = new Map<string, string>();

  for (const { set, origin } of ds.setEntries) {
    const where = `${set.id}`;
    if (seenSetIds.has(set.id)) {
      error(where, `duplicate regulation set id (also in ${seenSetIds.get(set.id)})`, origin);
    } else {
      seenSetIds.set(set.id, origin);
    }

    if (!ds.states.has(set.state)) {
      error(`${where}.state`, `unknown state ${set.state}`, origin);
    }
    if (!ds.sources.has(set.source_id)) {
      error(`${where}.source_id`, `unknown source ${set.source_id}`, origin);
    }
    if (set.species_id && !ds.species.has(set.species_id)) {
      error(`${where}.species_id`, `unknown species ${set.species_id}`, origin);
    }
    const coveredIds = new Set<string>();
    for (const speciesId of set.covers_species_ids ?? []) {
      if (coveredIds.has(speciesId)) {
        error(`${where}.covers_species_ids`, `duplicate covered species ${speciesId}`, origin);
      }
      coveredIds.add(speciesId);
      if (!ds.species.has(speciesId)) {
        error(`${where}.covers_species_ids`, `unknown covered species ${speciesId}`, origin);
      }
      if (speciesId === set.species_id) {
        error(
          `${where}.covers_species_ids`,
          `covered species ${speciesId} duplicates species_id`,
          origin,
        );
      }
    }

    if (set.scope === "waterbody") {
      const meta = set.waterbody_id ? ds.waterbodies.get(set.waterbody_id) : undefined;
      if (!meta) {
        error(`${where}.waterbody_id`, `unknown waterbody ${set.waterbody_id}`, origin);
      } else {
        if (meta.state !== set.state) {
          error(`${where}.waterbody_id`, `waterbody belongs to ${meta.state}, not ${set.state}`, origin);
        }
        if (set.water_type && meta.type !== set.water_type) {
          warn(
            `${where}.water_type`,
            `set says ${set.water_type}, waterbody meta says ${meta.type}`,
            origin,
          );
        }
        const index = ds.waterbodyIndex.get(set.state);
        if (index && !index.some((w) => w.id === meta.id)) {
          warn(`${where}.waterbody_id`, `waterbody ${meta.id} is not in the state exception index`, origin);
        }
      }
    }

    const state = ds.states.get(set.state);
    if (state) {
      if (set.effective.from < state.effective.from || set.effective.to > state.effective.to) {
        warn(
          `${where}.effective`,
          `window ${set.effective.from}..${set.effective.to} is outside state window ${state.effective.from}..${state.effective.to}`,
          origin,
        );
      }
    }

    const variantIds = new Set<string>();
    for (const variant of set.variants) {
      if (variantIds.has(variant.id)) {
        error(`${where}.variants`, `duplicate variant id ${variant.id}`, origin);
      }
      variantIds.add(variant.id);

      const daily = variant.bag?.daily;
      const possession = variant.bag?.possession;
      if (
        daily != null &&
        possession != null &&
        possession < daily &&
        variant.bag?.possession_exception !== true
      ) {
        error(
          `${where}.${variant.id}.bag`,
          `possession ${possession} < daily ${daily} without possession_exception`,
          origin,
        );
      }

      if (set.status === "published" && (!variant.evidence || variant.evidence.length === 0)) {
        error(`${where}.${variant.id}.evidence`, "published variant has no evidence quote", origin);
      }
      if (set.status === "draft" && (!variant.evidence || variant.evidence.length === 0)) {
        warn(`${where}.${variant.id}.evidence`, "draft variant has no evidence quote", origin);
      }
    }

    if (set.status === "published" && !set.verified) {
      error(`${where}.verified`, "published set is missing verified_at/by", origin);
    }
    if (set.status === "draft" && !set.verified) {
      warn(`${where}.verified`, "draft set has no verified_at/by", origin);
    }
  }

  for (const state of ds.states.values()) {
    for (const sourceId of state.source_ids ?? []) {
      if (!ds.sources.has(sourceId)) {
        error(`${state.code}.source_ids`, `unknown source ${sourceId}`);
      }
    }
  }

  const exactScopes = new Map<string, string>();
  for (const { set } of ds.setEntries) {
    if (!set.species_id) continue;
    const key = `${set.state}|${set.scope}|${set.waterbody_id ?? ""}|${set.species_id}`;
    if (!exactScopes.has(key)) exactScopes.set(key, set.id);
  }
  for (const { set, origin } of ds.setEntries) {
    for (const speciesId of set.covers_species_ids ?? []) {
      const key = `${set.state}|${set.scope}|${set.waterbody_id ?? ""}|${speciesId}`;
      const exact = exactScopes.get(key);
      if (exact) {
        error(
          `${set.id}.covers_species_ids`,
          `species ${speciesId} already has exact set ${exact} at the same scope`,
          origin,
        );
      }
    }
  }

  for (const [state, list] of ds.waterbodyIndex) {
    const officialIds = new Set<string>();
    const names = new Set<string>();
    for (const waterbody of list) {
      if (waterbody.state !== state) {
        error(`${state}.waterbodies`, `${waterbody.id} belongs to ${waterbody.state}`);
      }
      if (officialIds.has(waterbody.official_water_id)) {
        error(
          `${state}.waterbodies`,
          `duplicate official_water_id ${waterbody.official_water_id} (${waterbody.name})`,
        );
      }
      officialIds.add(waterbody.official_water_id);
      if (names.has(waterbody.name)) {
        warn(`${state}.waterbodies`, `duplicate waterbody name ${waterbody.name}`);
      }
      names.add(waterbody.name);
    }
  }

  return issues;
}

export function formatIssues(issues: Issue[]): string {
  if (issues.length === 0) return "OK: no issues";
  return issues
    .map((i) => {
      const file = i.file ? `${i.file}: ` : "";
      return `${i.level.toUpperCase()} ${file}${i.path} — ${i.message}`;
    })
    .join("\n");
}
