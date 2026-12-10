import path from "node:path";
import { DATA_DIR } from "./paths";
import {
  changelogFileSchema,
  noticesFileSchema,
  stateFileSchema,
  statewideFileSchema,
  topLakesFileSchema,
  waterbodyFileSchema,
  waterbodyIndexFileSchema,
  waterbodyMapFileSchema,
  sourcesFileSchema,
  speciesFileSchema,
  type ChangelogEntry,
  type Notice,
  type RegulationSet,
  type Source,
  type Species,
  type State,
  type StatewideFile,
  type TopLakesFile,
  type WaterbodyFile,
  type WaterbodyMeta,
} from "./schema";
import { listDirs, listFiles, readYaml } from "./io";

export interface SetEntry {
  set: RegulationSet;
  origin: string;
}

export interface Dataset {
  states: Map<string, State>;
  sources: Map<string, Source>;
  species: Map<string, Species>;
  waterbodies: Map<string, WaterbodyMeta>;
  waterbodyIndex: Map<string, WaterbodyMeta[]>;
  statewide: Map<string, StatewideFile>;
  waterbodyFiles: Map<string, WaterbodyFile>;
  topLakes: Map<string, TopLakesFile>;
  notices: Map<string, Notice[]>;
  changelog: ChangelogEntry[];
  setEntries: SetEntry[];
}

export function loadDataset(dataDir: string = DATA_DIR): Dataset {
  const states = new Map<string, State>();
  const sources = new Map<string, Source>();
  const species = new Map<string, Species>();
  const waterbodies = new Map<string, WaterbodyMeta>();
  const waterbodyIndex = new Map<string, WaterbodyMeta[]>();
  const statewide = new Map<string, StatewideFile>();
  const waterbodyFiles = new Map<string, WaterbodyFile>();
  const topLakes = new Map<string, TopLakesFile>();
  const notices = new Map<string, Notice[]>();
  const changelog: ChangelogEntry[] = [];
  const setEntries: SetEntry[] = [];

  for (const file of listFiles(path.join(dataDir, "sources"), ".yml")) {
    const parsed = readYaml(file, sourcesFileSchema);
    for (const source of parsed.sources) {
      if (sources.has(source.id)) throw new Error(`Duplicate source id ${source.id} in ${file}`);
      sources.set(source.id, source);
    }
  }

  for (const file of listFiles(path.join(dataDir, "species"), ".yml")) {
    const parsed = readYaml(file, speciesFileSchema);
    for (const item of parsed.species) {
      if (species.has(item.id)) throw new Error(`Duplicate species id ${item.id} in ${file}`);
      species.set(item.id, item);
    }
  }

  for (const file of listFiles(path.join(dataDir, "changelog"), ".yml")) {
    const parsed = readYaml(file, changelogFileSchema);
    changelog.push(...parsed.entries);
  }
  changelog.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  for (const dir of listDirs(path.join(dataDir, "states"))) {
    const stateFile = path.join(dir, "state.yml");
    const state = readYaml(stateFile, stateFileSchema);
    states.set(state.code, state);

    const noticesFile = path.join(dir, "notices.yml");
    if (listFiles(dir, ".yml").includes(noticesFile)) {
      const parsed = readYaml(noticesFile, noticesFileSchema);
      if (parsed.state !== state.code) {
        throw new Error(
          `Notices file ${noticesFile} says ${parsed.state}, expected ${state.code}`,
        );
      }
      notices.set(state.code, parsed.notices);
    }

    const statewideFile = path.join(dir, "statewide.yml");
    if (listFiles(dir, ".yml").includes(statewideFile)) {
      const parsed = readYaml(statewideFile, statewideFileSchema);
      statewide.set(state.code, parsed);
      for (const set of parsed.sets) {
        setEntries.push({ set, origin: statewideFile });
      }
    }

    const waterbodyDir = path.join(dir, "waterbodies");
    const indexFile = path.join(waterbodyDir, "index.yml");
    if (listFiles(waterbodyDir, ".yml").includes(indexFile)) {
      const parsed = readYaml(indexFile, waterbodyIndexFileSchema);
      waterbodyIndex.set(state.code, parsed.waterbodies);
      for (const meta of parsed.waterbodies) {
        if (!waterbodies.has(meta.id)) waterbodies.set(meta.id, meta);
      }
    }

    const mapFile = path.join(waterbodyDir, "map.yml");
    for (const file of listFiles(waterbodyDir, ".yml")) {
      if (file === indexFile || file === mapFile) continue;
      const parsed = readYaml(file, waterbodyFileSchema);
      if (waterbodyFiles.has(parsed.waterbody.id)) {
        throw new Error(`Duplicate waterbody id ${parsed.waterbody.id} in ${file}`);
      }
      waterbodyFiles.set(parsed.waterbody.id, parsed);
      waterbodies.set(parsed.waterbody.id, parsed.waterbody);
      for (const set of parsed.sets) {
        setEntries.push({ set, origin: file });
      }
    }

    if (listFiles(waterbodyDir, ".yml").includes(mapFile)) {
      const overlay = readYaml(mapFile, waterbodyMapFileSchema);
      if (overlay.state !== state.code) {
        throw new Error(`map file ${mapFile} says ${overlay.state}, expected ${state.code}`);
      }
      for (const entry of overlay.waterbodies) {
        const fields = {
          ...(entry.geo ? { geo: entry.geo } : {}),
          ...(entry.access_points ? { access_points: entry.access_points } : {}),
          ...(entry.stocking ? { stocking: entry.stocking } : {}),
          ...(entry.stocking_note ? { stocking_note: entry.stocking_note } : {}),
          ...(entry.attractors ? { attractors: entry.attractors } : {}),
        };
        const file = waterbodyFiles.get(entry.id);
        const indexEntry = waterbodyIndex.get(state.code)?.find((meta) => meta.id === entry.id);
        if (!file && !indexEntry) {
          throw new Error(`map file ${mapFile} references unknown waterbody ${entry.id}`);
        }
        const targets = new Set(
          [file?.waterbody, indexEntry, waterbodies.get(entry.id)].filter(
            (meta): meta is NonNullable<typeof meta> => Boolean(meta),
          ),
        );
        for (const meta of targets) {
          if (
            meta.geo ||
            meta.access_points ||
            meta.stocking ||
            meta.stocking_note ||
            meta.attractors
          ) {
            throw new Error(
              `waterbody ${entry.id} defines map metadata inline; keep it in ${mapFile}`,
            );
          }
          Object.assign(meta, fields);
        }
        if (file) waterbodyFiles.set(entry.id, file);
      }
    }

    const topLakesFile = path.join(dir, "map", "top-lakes.yml");
    if (listFiles(path.join(dir, "map"), ".yml").includes(topLakesFile)) {
      const parsed = readYaml(topLakesFile, topLakesFileSchema);
      if (parsed.state !== state.code) {
        throw new Error(`top-lakes file ${topLakesFile} says ${parsed.state}, expected ${state.code}`);
      }
      topLakes.set(state.code, parsed);
    }
  }

  return {
    states,
    sources,
    species,
    waterbodies,
    waterbodyIndex,
    statewide,
    waterbodyFiles,
    topLakes,
    notices,
    changelog,
    setEntries,
  };
}
