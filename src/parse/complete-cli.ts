import path from "node:path";
import { parseArgs } from "node:util";
import { loadDataset } from "../load";
import { ROOT, rawStateDir } from "../paths";
import { exists, readText, readYamlRaw, writeYaml } from "../io";
import { sha256, slugify } from "../util";
import { parseWaterbodyComplete } from "./waterbody-complete";
import type { Snapshot } from "../schema";

interface RawMeta extends Snapshot {
  content_type?: string;
}

interface CliValues {
  state: string;
  water?: string;
  all: boolean;
  write: boolean;
  force: boolean;
  out?: string;
  help: boolean;
}

const HELP = `Complete waterbody parser

Usage:
  tsx src/parse/complete-cli.ts --water 0061 [--write]
  tsx src/parse/complete-cli.ts --all [--write] [--force]

Options:
  --state tx     State code (default: tx)
  --water ID     Official TPWD water id
  --all          Parse every indexed waterbody without a curated data file
  --write        Write draft proposals under raw/<state>/parsed/waterbodies/
  --force        Include waterbodies that already have a curated data file
  --out DIR      Override proposal output directory

This command never writes under data/. Generated sets are drafts for review.
`;

function parseCli(): CliValues {
  const { values } = parseArgs({
    options: {
      state: { type: "string", default: "tx" },
      water: { type: "string" },
      all: { type: "boolean", default: false },
      write: { type: "boolean", default: false },
      force: { type: "boolean", default: false },
      out: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  return {
    state: (values.state as string).toLowerCase(),
    water: values.water as string | undefined,
    all: values.all as boolean,
    write: values.write as boolean,
    force: values.force as boolean,
    out: values.out as string | undefined,
    help: values.help as boolean,
  };
}

function readRaw(dir: string, id: string): { html: string; meta: RawMeta } {
  const htmlPath = path.join(dir, `${id}.html`);
  const metaPath = path.join(dir, `${id}.meta.json`);
  if (!exists(htmlPath) || !exists(metaPath)) {
    throw new Error(`missing snapshot ${path.relative(ROOT, htmlPath)}`);
  }
  const meta = readYamlRaw(metaPath) as RawMeta;
  if (!meta?.sha256 || !meta?.fetched_at || !meta?.url) {
    throw new Error(`invalid snapshot metadata ${path.relative(ROOT, metaPath)}`);
  }
  const html = readText(htmlPath);
  const actual = sha256(html);
  if (actual !== meta.sha256) {
    throw new Error(
      `snapshot hash mismatch for ${path.relative(ROOT, htmlPath)} (expected ${meta.sha256.slice(0, 12)}, got ${actual.slice(0, 12)})`,
    );
  }
  return { html, meta };
}

function main(): void {
  const values = parseCli();
  if (values.help) {
    console.log(HELP);
    return;
  }
  if (!values.water && !values.all) {
    throw new Error("pass --water <id> or --all");
  }

  const code = values.state.toUpperCase();
  const ds = loadDataset();
  const state = ds.states.get(code);
  if (!state) throw new Error(`state ${code} not found`);
  const index = ds.waterbodyIndex.get(code) ?? [];
  const source = [...ds.sources.values()].find((item) =>
    item.url_pattern?.includes("{water_id}"),
  );
  if (!source) throw new Error(`state ${code} has no waterbody source with a url pattern`);

  const curatedIds = new Set(
    [...ds.waterbodyFiles.values()]
      .filter((file) => file.waterbody.state === code)
      .map((file) => file.waterbody.official_water_id),
  );

  let targets = index;
  if (values.water) {
    targets = index.filter((meta) => meta.official_water_id === values.water);
    if (targets.length === 0) {
      throw new Error(`official water id ${values.water} is not in the exception index`);
    }
  } else if (!values.force) {
    targets = targets.filter((meta) => !curatedIds.has(meta.official_water_id));
  }

  const outDir =
    values.out ?? path.join(rawStateDir(code), "parsed", "waterbodies");
  const rawDir = path.join(rawStateDir(code), "waterbodies");

  let parsed = 0;
  let written = 0;
  let zeroSets = 0;
  let warnings = 0;
  let skippedCurated = 0;

  for (const meta of targets) {
    if (!values.force && curatedIds.has(meta.official_water_id)) {
      skippedCurated += 1;
      continue;
    }
    let raw: { html: string; meta: RawMeta };
    try {
      raw = readRaw(rawDir, meta.official_water_id);
    } catch (error) {
      console.error(
        `error: ${meta.name} (${meta.official_water_id}): ${error instanceof Error ? error.message : String(error)}`,
      );
      continue;
    }

    const result = parseWaterbodyComplete(raw.html, {
      state: code,
      sourceId: source.id,
      effective: state.effective,
      url: raw.meta.url,
      waterbodyId: meta.id,
      officialWaterId: meta.official_water_id,
      verifiedAt: raw.meta.fetched_at.slice(0, 10),
      waterbodyName: meta.name,
    });
    parsed += 1;
    warnings += result.warnings.length;
    if (result.sets.length === 0) zeroSets += 1;

    const file = path.join(outDir, `${slugify(meta.name)}.yml`);
    if (values.write && result.sets.length > 0) {
      writeYaml(file, {
        waterbody: result.waterbody,
        snapshot: {
          url: raw.meta.url,
          fetched_at: raw.meta.fetched_at,
          sha256: raw.meta.sha256,
        },
        ...(result.page_notes.length > 0 ? { page_notes: result.page_notes } : {}),
        sets: result.sets,
      });
      written += 1;
    }

    const flag = result.sets.length === 0 ? " [no sets]" : "";
    console.log(
      `${meta.official_water_id}\t${meta.name}\t${result.sets.length} sets\t${result.warnings.length} warnings${flag}`,
    );
    for (const warning of result.warnings) {
      console.warn(`  warning: ${warning}`);
    }
  }

  console.log(
    `\nsummary: ${parsed} parsed, ${written} written, ${zeroSets} with no sets, ${warnings} warnings` +
      (skippedCurated > 0 ? `, ${skippedCurated} curated skipped` : ""),
  );
  if (!values.write) console.log("dry run: pass --write to write draft proposals");
}

try {
  main();
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
