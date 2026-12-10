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
      for (const evidence of variant.evidence ?? []) {
        if (evidence.source_id && !ds.sources.has(evidence.source_id)) {
          error(
            `${where}.${variant.id}.evidence[${evidence.field_path}].source_id`,
            `unknown source ${evidence.source_id}`,
            origin,
          );
        }
      }
    }

    if (set.status === "published" && !set.verified) {
      error(`${where}.verified`, "published set is missing verified_at/by", origin);
    }
    if (set.status === "draft" && !set.verified) {
      warn(`${where}.verified`, "draft set has no verified_at/by", origin);
    }
  }

  const seenNoticeIds = new Map<string, string>();
  for (const [stateCode, notices] of ds.notices) {
    for (const notice of notices) {
      const where = `notice ${notice.id}`;
      if (notice.state !== stateCode) {
        error(`${where}.state`, `notice belongs to ${notice.state}, file says ${stateCode}`);
      }
      if (seenNoticeIds.has(notice.id)) {
        error(`${where}.id`, `duplicate notice id (also in ${seenNoticeIds.get(notice.id)})`);
      } else {
        seenNoticeIds.set(notice.id, stateCode);
      }
      if (!ds.sources.has(notice.source_id)) {
        error(`${where}.source_id`, `unknown source ${notice.source_id}`);
      }
      for (const speciesId of notice.species_ids ?? []) {
        if (!ds.species.has(speciesId)) {
          error(`${where}.species_ids`, `unknown species ${speciesId}`);
        }
      }
      if (notice.waterbody_id) {
        const meta = ds.waterbodies.get(notice.waterbody_id);
        if (!meta) {
          error(`${where}.waterbody_id`, `unknown waterbody ${notice.waterbody_id}`);
        } else if (meta.state !== notice.state) {
          error(
            `${where}.waterbody_id`,
            `waterbody belongs to ${meta.state}, not ${notice.state}`,
          );
        } else if (notice.zone_key) {
          const zones = new Set<string>();
          for (const set of ds.waterbodyFiles.get(meta.id)?.sets ?? []) {
            if (set.zone) zones.add(set.zone.key);
          }
          if (!zones.has(notice.zone_key)) {
            warn(
              `${where}.zone_key`,
              `zone ${notice.zone_key} is not defined on waterbody ${meta.id}`,
            );
          }
        }
      }
      const state = ds.states.get(notice.state);
      if (state) {
        if (
          notice.effective.from < state.effective.from ||
          (notice.effective.to && notice.effective.to > state.effective.to)
        ) {
          warn(
            `${where}.effective`,
            `window is outside state window ${state.effective.from}..${state.effective.to}`,
          );
        }
      }
      if (notice.status === "published" && !notice.verified) {
        error(`${where}.verified`, "published notice is missing verified_at/by");
      }
      if (notice.status === "draft" && !notice.verified) {
        warn(`${where}.verified`, "draft notice has no verified_at/by");
      }
    }
  }

  for (const state of ds.states.values()) {
    for (const sourceId of state.source_ids ?? []) {
      if (!ds.sources.has(sourceId)) {
        error(`${state.code}.source_ids`, `unknown source ${sourceId}`);
      }
    }
  }

  const seenSlugs = new Map<string, string>();
  for (const state of ds.states.values()) {
    const existing = seenSlugs.get(state.slug);
    if (existing) {
      error(`${state.code}.slug`, `state slug ${state.slug} is also used by ${existing}`);
    } else {
      seenSlugs.set(state.slug, state.code);
    }
  }

  const zoneScopes = new Map<string, string>();
  for (const { set, origin } of ds.setEntries) {
    if (!set.zone) continue;
    const key = `${set.state}|${set.scope}|${set.waterbody_id ?? ""}|${set.species_id ?? set.species_group ?? ""}|${set.zone.key}`;
    const existing = zoneScopes.get(key);
    if (existing) {
      error(
        `${set.id}.zone.key`,
        `zone ${set.zone.key} already used by set ${existing} at the same scope`,
        origin,
      );
    } else {
      zoneScopes.set(key, set.id);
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

  const currentYear = new Date().getUTCFullYear();

  for (const meta of ds.waterbodies.values()) {
    if (meta.geo && !ds.sources.has(meta.geo.source_id)) {
      error(`${meta.id}.geo.source_id`, `unknown source ${meta.geo.source_id}`);
    }
    (meta.access_points ?? []).forEach((point, index) => {
      if (!ds.sources.has(point.source_id)) {
        error(
          `${meta.id}.access_points[${index}].source_id`,
          `unknown source ${point.source_id}`,
        );
      }
    });
    const stockingKeys = new Set<string>();
    (meta.stocking ?? []).forEach((record, index) => {
      if (!ds.species.has(record.species_id)) {
        error(
          `${meta.id}.stocking[${index}].species_id`,
          `unknown species ${record.species_id}`,
        );
      }
      if (!ds.sources.has(record.source_id)) {
        error(
          `${meta.id}.stocking[${index}].source_id`,
          `unknown source ${record.source_id}`,
        );
      }
      if (record.year > currentYear) {
        error(
          `${meta.id}.stocking[${index}].year`,
          `stocking year ${record.year} is after the current year ${currentYear}`,
        );
      }
      const key = `${record.species_id}|${record.year}|${record.size ?? ""}`;
      if (stockingKeys.has(key)) {
        error(
          `${meta.id}.stocking[${index}]`,
          `duplicate stocking record for ${record.species_id} in ${record.year}`,
        );
      }
      stockingKeys.add(key);
    });
    (meta.attractors ?? []).forEach((attractor, index) => {
      if (!ds.sources.has(attractor.source_id)) {
        error(
          `${meta.id}.attractors[${index}].source_id`,
          `unknown source ${attractor.source_id}`,
        );
      }
    });

    const points: { label: string; lat: number; lon: number }[] = [
      ...(meta.access_points ?? []).map((point, index) => ({
        label: `access_points[${index}]`,
        lat: point.lat,
        lon: point.lon,
      })),
      ...(meta.attractors ?? []).map((point, index) => ({
        label: `attractors[${index}]`,
        lat: point.lat,
        lon: point.lon,
      })),
    ];
    const seenPoints = new Set<string>();
    for (const point of points) {
      const key = `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
      if (seenPoints.has(key)) {
        error(
          `${meta.id}.${point.label}`,
          `duplicate map point at ${point.lat},${point.lon}`,
        );
      }
      seenPoints.add(key);
    }

    if (meta.state === "TX" && meta.geo) {
      const { center, bounds } = meta.geo;
      const inTexas = (lat: number, lon: number) =>
        lat >= 25.5 && lat <= 36.6 && lon >= -106.7 && lon <= -93.4;
      if (!inTexas(center.lat, center.lon)) {
        error(`${meta.id}.geo.center`, `center falls outside the Texas envelope`);
      }
      if (bounds) {
        for (const [label, lat, lon] of [
          ["north-west", bounds.north, bounds.west],
          ["north-east", bounds.north, bounds.east],
          ["south-west", bounds.south, bounds.west],
          ["south-east", bounds.south, bounds.east],
        ] as const) {
          if (!inTexas(lat, lon)) {
            error(`${meta.id}.geo.bounds`, `${label} corner falls outside the Texas envelope`);
            break;
          }
        }
        const tolerance = 0.02;
        for (const point of points) {
          if (
            point.lat < bounds.south - tolerance ||
            point.lat > bounds.north + tolerance ||
            point.lon < bounds.west - tolerance ||
            point.lon > bounds.east + tolerance
          ) {
            warn(
              `${meta.id}.${point.label}`,
              `point ${point.lat},${point.lon} falls outside the geo bounds`,
            );
          }
        }
      }
    }
  }

  for (const [state, list] of ds.waterbodyIndex) {
    const officialIds = new Set<string>();
    const names = new Set<string>();
    const ids = new Set<string>();
    for (const waterbody of list) {
      if (waterbody.state !== state) {
        error(`${state}.waterbodies`, `${waterbody.id} belongs to ${waterbody.state}`);
      }
      if (ids.has(waterbody.id)) {
        error(`${state}.waterbodies`, `duplicate waterbody id ${waterbody.id} in index`);
      }
      ids.add(waterbody.id);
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

  for (const [state, manifest] of ds.topLakes) {
    for (const entry of manifest.waterbodies) {
      const meta = ds.waterbodies.get(entry.id);
      const where = `top-lakes ${state} ${entry.id}`;
      if (!meta) {
        error(where, `unknown waterbody ${entry.id}`);
        continue;
      }
      if (meta.state !== state) {
        error(where, `waterbody belongs to ${meta.state}, not ${state}`);
      }
      const report = entry.tier === "A" ? error : warn;
      if (!meta.geo) {
        report(`${where}.geo`, `tier ${entry.tier} top lake is missing geo metadata`);
      }
      if (!meta.access_points || meta.access_points.length === 0) {
        report(`${where}.access_points`, `tier ${entry.tier} top lake is missing access points`);
      }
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
