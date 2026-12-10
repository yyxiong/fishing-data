import path from "node:path";
import { distDataDir } from "./paths";
import type { Dataset } from "./load";
import { writeJson } from "./io";
import type { Notice, RegulationSet, WaterbodyMeta } from "./schema";

const SCHEMA_VERSION = 2;

export interface BuildOptions {
  includeDraft?: boolean;
  outDir?: string;
}

export interface BuildResult {
  files: string[];
  published: number;
  draftOmitted: number;
}

interface WaterbodyOutput {
  waterbody: WaterbodyMeta;
  sets: RegulationSet[];
}

function visibleSets(sets: RegulationSet[], includeDraft: boolean): RegulationSet[] {
  return sets.filter((set) => includeDraft || set.status === "published");
}

function visibleNotices(notices: Notice[], includeDraft: boolean): Notice[] {
  return notices
    .filter((notice) => includeDraft || notice.status === "published")
    .sort((a, b) => a.effective.from.localeCompare(b.effective.from) || a.id.localeCompare(b.id));
}

function stateSourceIds(
  declared: string[] | undefined,
  sets: RegulationSet[],
  waterbodies: WaterbodyOutput[],
  notices: Notice[],
): Set<string> {
  const ids = new Set(declared ?? []);
  const add = (id: string | undefined) => {
    if (id) ids.add(id);
  };
  const addSet = (set: RegulationSet) => {
    add(set.source_id);
    for (const variant of set.variants) {
      for (const evidence of variant.evidence ?? []) add(evidence.source_id);
    }
  };

  for (const set of sets) addSet(set);
  for (const entry of waterbodies) {
    for (const set of entry.sets) addSet(set);
    add(entry.waterbody.geo?.source_id);
    for (const point of entry.waterbody.access_points ?? []) add(point.source_id);
    for (const record of entry.waterbody.stocking ?? []) add(record.source_id);
    for (const attractor of entry.waterbody.attractors ?? []) add(attractor.source_id);
  }
  for (const notice of notices) {
    add(notice.source_id);
    add(notice.evidence.source_id);
  }
  return ids;
}

export function buildDataset(ds: Dataset, options: BuildOptions = {}): BuildResult {
  const includeDraft = options.includeDraft ?? false;
  const outDir = options.outDir ?? distDataDir();
  const files: string[] = [];
  let published = 0;
  let draftOmitted = 0;

  const allSets = ds.setEntries.map((entry) => entry.set);
  const stateCodes = [...ds.states.keys()].sort();

  const indexStates: Array<Record<string, unknown>> = [];

  for (const code of stateCodes) {
    const state = ds.states.get(code)!;
    const statewideFile = ds.statewide.get(code);
    const statewideSets = visibleSets(statewideFile?.sets ?? [], includeDraft);
    const stateNotices = visibleNotices(ds.notices.get(code) ?? [], includeDraft);
    const wbIndex = ds.waterbodyIndex.get(code) ?? [];
    const wbFiles = [...ds.waterbodyFiles.values()]
      .filter((file) => file.waterbody.state === code)
      .sort((a, b) => a.waterbody.id.localeCompare(b.waterbody.id));

    const waterbodies: WaterbodyOutput[] = [];
    const seen = new Set<string>();

    for (const meta of wbIndex) {
      const file = wbFiles.find((candidate) => candidate.waterbody.id === meta.id);
      const sets = visibleSets(file?.sets ?? [], includeDraft);
      waterbodies.push({ waterbody: meta, sets });
      seen.add(meta.id);
    }
    for (const file of wbFiles) {
      if (seen.has(file.waterbody.id)) continue;
      waterbodies.push({
        waterbody: file.waterbody,
        sets: visibleSets(file.sets, includeDraft),
      });
    }

    const waterbodySetCount = waterbodies.reduce((sum, entry) => sum + entry.sets.length, 0);

    const statePublished =
      allSets.filter((set) => set.state === code && set.status === "published").length;

    const sourceIds = stateSourceIds(
      state.source_ids,
      statewideSets,
      waterbodies,
      stateNotices,
    );
    const output = {
      schema_version: SCHEMA_VERSION,
      state,
      species: [...ds.species.values()],
      sources: [...sourceIds].flatMap((id) => {
        const source = ds.sources.get(id);
        return source ? [source] : [];
      }),
      statewide: statewideSets,
      waterbodies,
      notices: stateNotices,
    };

    const relative = path.join("states", `${code.toLowerCase()}.json`);
    writeJson(path.join(outDir, relative), output);
    files.push(relative);

    indexStates.push({
      code: state.code,
      slug: state.slug,
      name: state.name,
      agency: state.agency,
      effective: state.effective,
      counts: {
        statewide: statewideSets.length,
        waterbodies: waterbodies.length,
        rules: waterbodySetCount,
        notices: stateNotices.length,
      },
      published: statePublished,
    });
  }

  const index = {
    schema_version: SCHEMA_VERSION,
    generated_from: "data",
    counts: {
      states: indexStates.length,
      species: ds.species.size,
      sources: ds.sources.size,
      sets: allSets.filter((set) => includeDraft || set.status === "published").length,
      waterbodies: ds.waterbodies.size,
      notices: [...ds.notices.values()]
        .flat()
        .filter((notice) => includeDraft || notice.status === "published").length,
    },
    states: indexStates,
    files: files.sort(),
  };
  writeJson(path.join(outDir, "index.json"), index);
  files.push("index.json");

  writeJson(path.join(outDir, "changelog.json"), {
    schema_version: SCHEMA_VERSION,
    entries: ds.changelog,
  });
  files.push("changelog.json");

  published = allSets.filter((set) => set.status === "published").length;
  draftOmitted = includeDraft ? 0 : allSets.length - published;

  return { files: files.sort(), published, draftOmitted };
}
