import path from "node:path";
import { parseArgs } from "node:util";
import { fetchText } from "./fetch/client";
import { loadDataset } from "./load";
import { validateDataset, formatIssues } from "./validate";
import { buildDataset } from "./build";
import { diffDatasets, formatDiff } from "./diff";
import { parseStatewide } from "./parse/statewide";
import { parseExceptions } from "./parse/exceptions";
import { parseWaterbody } from "./parse/waterbody";
import { cleanText } from "./parse/text";
import { rawStateDir, stateDir } from "./paths";
import { exists, readText, readYamlRaw, writeJson, writeText, writeYaml } from "./io";
import { sha256, slugify } from "./util";
import type { Snapshot, Source, State, WaterbodyMeta } from "./schema";

interface RawMeta extends Snapshot {
  content_type?: string;
}

interface ResolvedSources {
  state: State;
  statewide: Source;
  exceptions: Source;
  waterbody: Source;
}

const HELP = `fishing-data CLI

Usage:
  tsx src/cli.ts fetch --state tx [--water 0433] [--name "Lake Fork"] [--data DIR]
  tsx src/cli.ts parse --state tx [--water 0433] [--name "Lake Fork"] [--write] [--allow-warnings] [--allow-structural-change] [--data DIR]
  tsx src/cli.ts validate [--data DIR]
  tsx src/cli.ts build [--include-draft] [--out DIR] [--data DIR]
  tsx src/cli.ts diff --base DIR [--fail-on-change] [--data DIR]
  tsx src/cli.ts refresh --state tx [--water 0433] [--name "Lake Fork"] [--write] [--allow-structural-change] [--data DIR]

Notes:
  - fetch writes HTML snapshots and metadata under raw/<state>/ (gitignored).
  - parse reads the latest snapshot, verifies its sha256, then writes YAML with --write.
  - build emits deterministic JSON under dist/data/ (published sets only unless --include-draft).
`;

function stateCode(value: string): string {
  return value.toUpperCase();
}

function resolveSources(ds: ReturnType<typeof loadDataset>, code: string): ResolvedSources {
  const state = ds.states.get(code);
  if (!state) throw new Error(`state ${code} not found under data/states`);

  const sources = (state.source_ids ?? [])
    .map((id) => ds.sources.get(id))
    .filter((source): source is Source => Boolean(source));

  const statewide = sources.find(
    (source) => Boolean(source.url) && /bag|length|limit/i.test(`${source.id} ${source.title ?? ""}`),
  );
  const exceptions = sources.find((source) => /exception/i.test(`${source.id} ${source.title ?? ""}`));
  const waterbody = sources.find((source) => source.url_pattern?.includes("{water_id}"));

  if (!statewide?.url) throw new Error(`state ${code} has no statewide source with a URL`);
  if (!exceptions?.url) throw new Error(`state ${code} has no exceptions source with a URL`);
  if (!waterbody?.url_pattern) throw new Error(`state ${code} has no waterbody source with a URL pattern`);

  return { state, statewide, exceptions, waterbody };
}

async function saveSnapshot(url: string, dir: string, name: string): Promise<void> {
  const result = await fetchText(url);
  writeText(path.join(dir, `${name}.html`), result.body);
  writeJson(path.join(dir, `${name}.meta.json`), {
    url: result.url,
    fetched_at: result.fetched_at,
    sha256: result.sha256,
    content_type: result.content_type,
  });
  console.log(
    `fetched ${name}: HTTP ${result.status}, ${result.body.length} bytes, sha256 ${result.sha256.slice(0, 12)}`,
  );
}

function readRaw(dir: string, name: string): { body: string; meta: RawMeta } {
  const htmlPath = path.join(dir, `${name}.html`);
  const metaPath = path.join(dir, `${name}.meta.json`);
  if (!exists(htmlPath) || !exists(metaPath)) {
    throw new Error(`missing snapshot ${htmlPath}; run fetch first`);
  }
  const meta = readYamlRaw(metaPath) as RawMeta;
  if (!meta?.sha256 || !meta?.fetched_at || !meta?.url) {
    throw new Error(`invalid snapshot metadata ${metaPath}`);
  }
  const body = readText(htmlPath);
  const actual = sha256(body);
  if (actual !== meta.sha256) {
    throw new Error(`snapshot hash mismatch for ${htmlPath} (expected ${meta.sha256}, got ${actual})`);
  }
  return { body, meta };
}

function snapshotOf(meta: RawMeta): Snapshot {
  return { url: meta.url, fetched_at: meta.fetched_at, sha256: meta.sha256 };
}

function stableSnapshot(next: Snapshot, previous?: Snapshot): Snapshot {
  if (previous && previous.sha256 === next.sha256) {
    return { ...next, fetched_at: previous.fetched_at, url: previous.url };
  }
  return next;
}

function reconcileIndexNames(
  waterbodies: WaterbodyMeta[],
  ds: ReturnType<typeof loadDataset>,
  code: string,
): void {
  for (const meta of waterbodies) {
    const existing = [...ds.waterbodyFiles.values()].find(
      (file) =>
        file.waterbody.state === code &&
        file.waterbody.official_water_id === meta.official_water_id,
    );
    if (!existing) continue;
    meta.id = existing.waterbody.id;
    meta.name = existing.waterbody.name;
    meta.url = existing.waterbody.url;
    meta.type = existing.waterbody.type;
    if (existing.waterbody.county) meta.county = existing.waterbody.county;
    if (existing.waterbody.region) meta.region = existing.waterbody.region;
  }
}

function printWarnings(label: string, warnings: string[]): void {
  for (const warning of warnings) console.warn(`  warning [${label}]: ${warning}`);
}

async function cmdFetch(values: CliValues): Promise<void> {
  const code = stateCode(values.state);
  const ds = loadDataset(values.data);
  const sources = resolveSources(ds, code);
  const dir = rawStateDir(code);

  await saveSnapshot(sources.statewide.url!, dir, "statewide");
  await saveSnapshot(sources.exceptions.url!, dir, "exceptions");

  if (values.water) {
    const url = sources.waterbody.url_pattern!.replace("{water_id}", encodeURIComponent(values.water));
    await saveSnapshot(url, path.join(dir, "waterbodies"), values.water);
  }
}

async function cmdParse(values: CliValues): Promise<void> {
  const code = stateCode(values.state);
  const ds = loadDataset(values.data);
  const sources = resolveSources(ds, code);
  const dir = rawStateDir(code);

  const statewideRaw = readRaw(dir, "statewide");
  const statewideSnapshot = stableSnapshot(
    snapshotOf(statewideRaw.meta),
    ds.statewide.get(code)?.snapshot,
  );
  const statewide = parseStatewide(statewideRaw.body, {
    state: code,
    sourceId: sources.statewide.id,
    effective: sources.state.effective,
    verifiedAt: statewideSnapshot.fetched_at.slice(0, 10),
  });
  const previousStatewide = ds.statewide.get(code)?.sets.length ?? 0;
  if (
    !values.allowStructuralChange &&
    previousStatewide > 0 &&
    statewide.sets.length < previousStatewide
  ) {
    throw new Error(
      `statewide set count dropped from ${previousStatewide} to ${statewide.sets.length}; inspect the page, then rerun with --allow-structural-change`,
    );
  }
  console.log(`statewide: ${statewide.sets.length} regulation sets`);
  printWarnings("statewide", statewide.warnings);

  const exceptionsRaw = readRaw(dir, "exceptions");
  const exceptions = parseExceptions(exceptionsRaw.body, {
    state: code,
    baseUrl: sources.exceptions.url!,
  });
  console.log(`exceptions index: ${exceptions.waterbodies.length} waterbodies`);
  printWarnings("exceptions", exceptions.warnings);
  reconcileIndexNames(exceptions.waterbodies, ds, code);

  let waterbodyOutput: ReturnType<typeof parseWaterbody> | undefined;
  let waterbodySnapshot: Snapshot | undefined;
  let targetFile: string | undefined;

  if (values.water) {
    const waterbodyRaw = readRaw(path.join(dir, "waterbodies"), values.water);
    const h1 = waterbodyRaw.body.match(/<h1[^>]*>\s*Fishing Regulations for\s+([^<]+)<\/h1>/i)?.[1];
    const indexEntry = exceptions.waterbodies.find(
      (meta) => meta.official_water_id === values.water,
    );
    const name = cleanText(
      values.name ?? h1 ?? indexEntry?.name ?? `Waterbody ${values.water}`,
    );
    const id = `${code.toLowerCase()}-${slugify(name)}`;
    const existingWaterbody = [...ds.waterbodyFiles.values()].find(
      (file) =>
        file.waterbody.state === code &&
        file.waterbody.official_water_id === values.water,
    );
    const wbSnapshot = stableSnapshot(
      snapshotOf(waterbodyRaw.meta),
      existingWaterbody?.snapshot,
    );
    waterbodySnapshot = wbSnapshot;

    waterbodyOutput = parseWaterbody(waterbodyRaw.body, {
      state: code,
      sourceId: sources.waterbody.id,
      effective: sources.state.effective,
      url: waterbodyRaw.meta.url,
      waterbodyId: id,
      officialWaterId: values.water,
      verifiedAt: wbSnapshot.fetched_at.slice(0, 10),
      waterbodyName: name,
    });
    console.log(
      `waterbody ${name} (${values.water}): ${waterbodyOutput.sets.length} draft sections`,
    );
    printWarnings(name, waterbodyOutput.warnings);

    targetFile = path.join(
      stateDir(code),
      "waterbodies",
      `${slugify(waterbodyOutput.waterbody.name)}.yml`,
    );
    const writingProposal = exists(targetFile);

    if (indexEntry) {
      if (!writingProposal || indexEntry.name === waterbodyOutput.waterbody.name) {
        if (indexEntry.name !== waterbodyOutput.waterbody.name) {
          console.log(
            `  index name reconciled: ${indexEntry.name} -> ${waterbodyOutput.waterbody.name}`,
          );
        }
        indexEntry.id = waterbodyOutput.waterbody.id;
        indexEntry.name = waterbodyOutput.waterbody.name;
        indexEntry.url = waterbodyOutput.waterbody.url;
        indexEntry.type = waterbodyOutput.waterbody.type;
        if (waterbodyOutput.waterbody.county) indexEntry.county = waterbodyOutput.waterbody.county;
        if (waterbodyOutput.waterbody.region) indexEntry.region = waterbodyOutput.waterbody.region;
      } else {
        console.log(
          `  proposal name "${waterbodyOutput.waterbody.name}" differs from index "${indexEntry.name}"; index unchanged`,
        );
      }
    } else if (!writingProposal) {
      exceptions.waterbodies.push(waterbodyOutput.waterbody);
    }
  }

  if (!values.write) {
    console.log("dry run: no files written (pass --write to persist)");
    return;
  }

  const parseWarnings = [
    ...statewide.warnings,
    ...exceptions.warnings,
    ...(waterbodyOutput?.warnings ?? []),
  ];
  if (parseWarnings.length > 0 && !values.allowWarnings) {
    throw new Error(
      `parse emitted ${parseWarnings.length} warning(s); review every warning before writing, then rerun with --allow-warnings only if each is benign`,
    );
  }

  writeYaml(path.join(stateDir(code), "statewide.yml"), {
    state: code,
    snapshot: statewideSnapshot,
    sets: statewide.sets,
  });
  writeYaml(path.join(stateDir(code), "waterbodies", "index.yml"), {
    state: code,
    waterbodies: exceptions.waterbodies,
  });
  console.log(`wrote ${path.join(stateDir(code), "statewide.yml")}`);
  console.log(`wrote ${path.join(stateDir(code), "waterbodies", "index.yml")}`);

  if (waterbodyOutput && waterbodySnapshot && targetFile) {
    let outFile = targetFile;
    if (exists(outFile)) {
      outFile = path.join(dir, "parsed", "waterbodies", `${slugify(waterbodyOutput.waterbody.name)}.yml`);
      console.log(`  ${targetFile} exists; writing proposal instead`);
    }
    writeYaml(outFile, {
      waterbody: waterbodyOutput.waterbody,
      snapshot: waterbodySnapshot,
      ...(waterbodyOutput.page_notes.length > 0
        ? { page_notes: waterbodyOutput.page_notes }
        : {}),
      sets: waterbodyOutput.sets,
    });
    console.log(`wrote ${outFile}`);
  }
}

function cmdValidate(values: CliValues): void {
  const ds = loadDataset(values.data);
  const issues = validateDataset(ds);
  const errors = issues.filter((issue) => issue.level === "error").length;
  const warnings = issues.length - errors;
  console.log(formatIssues(issues));
  console.log(
    `summary: ${ds.states.size} states, ${ds.setEntries.length} sets, ${errors} errors, ${warnings} warnings`,
  );
  if (errors > 0) process.exitCode = 1;
}

function cmdBuild(values: CliValues): void {
  const ds = loadDataset(values.data);
  const issues = validateDataset(ds).filter((issue) => issue.level === "error");
  if (issues.length > 0) {
    console.error(formatIssues(issues));
    throw new Error(`refusing to build: ${issues.length} validation error(s)`);
  }
  const result = buildDataset(ds, {
    includeDraft: values.includeDraft,
    outDir: values.out,
  });
  console.log(
    `built ${result.files.length} files (${result.published} published, ${result.draftOmitted} drafts omitted)`,
  );
  for (const file of result.files) console.log(`  ${file}`);
}

function cmdDiff(values: CliValues): void {
  if (!values.base) throw new Error("diff requires --base <dir>");
  const base = loadDataset(values.base);
  const current = loadDataset(values.data);
  const diff = diffDatasets(base, current);
  console.log(formatDiff(diff));
  const changed = diff.added.length + diff.removed.length + diff.changed.length;
  console.log(
    `summary: ${diff.added.length} added, ${diff.removed.length} removed, ${diff.changed.length} fields changed`,
  );
  if (changed > 0 && values.failOnChange) process.exitCode = 1;
}

async function cmdRefresh(values: CliValues): Promise<void> {
  await cmdFetch(values);
  await cmdParse({ ...values, write: true });
  cmdValidate(values);
  if (process.exitCode) return;
  cmdBuild(values);
}

interface CliValues {
  state: string;
  water?: string;
  name?: string;
  write: boolean;
  includeDraft: boolean;
  out?: string;
  data?: string;
  base?: string;
  failOnChange: boolean;
  allowStructuralChange: boolean;
  allowWarnings: boolean;
  help: boolean;
}

function parseCli(): { command?: string; values: CliValues } {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      state: { type: "string", default: "tx" },
      water: { type: "string" },
      name: { type: "string" },
      write: { type: "boolean", default: false },
      "include-draft": { type: "boolean", default: false },
      out: { type: "string" },
      data: { type: "string" },
      base: { type: "string" },
      "fail-on-change": { type: "boolean", default: false },
      "allow-structural-change": { type: "boolean", default: false },
      "allow-warnings": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  return {
    command: positionals[0],
    values: {
      state: values.state as string,
      water: values.water as string | undefined,
      name: values.name as string | undefined,
      write: values.write as boolean,
      includeDraft: values["include-draft"] as boolean,
      out: values.out as string | undefined,
      data: values.data as string | undefined,
      base: values.base as string | undefined,
      failOnChange: values["fail-on-change"] as boolean,
      allowStructuralChange: values["allow-structural-change"] as boolean,
      allowWarnings: values["allow-warnings"] as boolean,
      help: values.help as boolean,
    },
  };
}

async function main(): Promise<void> {
  const { command, values } = parseCli();
  if (values.help || !command) {
    console.log(HELP);
    return;
  }

  switch (command) {
    case "fetch":
      await cmdFetch(values);
      break;
    case "parse":
      await cmdParse(values);
      break;
    case "validate":
      cmdValidate(values);
      break;
    case "build":
      cmdBuild(values);
      break;
    case "diff":
      cmdDiff(values);
      break;
    case "refresh":
      await cmdRefresh(values);
      break;
    default:
      throw new Error(`unknown command ${command}`);
  }
}

main().catch((err: unknown) => {
  console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
