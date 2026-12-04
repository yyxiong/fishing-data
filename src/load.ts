import path from "node:path";
import { DATA_DIR } from "./paths";
import {
  changelogFileSchema,
  noticesFileSchema,
  stateFileSchema,
  statewideFileSchema,
  waterbodyFileSchema,
  waterbodyIndexFileSchema,
  sourcesFileSchema,
  speciesFileSchema,
  type ChangelogEntry,
  type Notice,
  type RegulationSet,
  type Source,
  type Species,
  type State,
  type StatewideFile,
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

    for (const file of listFiles(waterbodyDir, ".yml")) {
      if (file === indexFile) continue;
      const parsed = readYaml(file, waterbodyFileSchema);
      waterbodyFiles.set(parsed.waterbody.id, parsed);
      waterbodies.set(parsed.waterbody.id, parsed.waterbody);
      for (const set of parsed.sets) {
        setEntries.push({ set, origin: file });
      }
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
    notices,
    changelog,
    setEntries,
  };
}
