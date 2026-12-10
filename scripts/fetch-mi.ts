import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";

interface SourceEntry {
  id: string;
  url?: string;
}

interface SourcesFile {
  sources: SourceEntry[];
}

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "raw", "mi");
const SOURCES = path.join(ROOT, "data", "sources", "mi-dnr.yml");
const FETCHABLE_ID = "mi-dnr-trout-lake-regs";

async function main(): Promise<void> {
  const parsed = parseYaml(await fs.readFile(SOURCES, "utf8")) as SourcesFile;
  const source = parsed.sources.find((entry) => entry.id === FETCHABLE_ID);
  if (!source?.url) {
    throw new Error(`${FETCHABLE_ID} with a url is missing from ${path.relative(ROOT, SOURCES)}`);
  }
  await fs.mkdir(OUT_DIR, { recursive: true });

  const response = await fetch(source.url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; creelwise-data-review/1.0)",
      Accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`${source.id}: HTTP ${response.status} from ${source.url}`);
  }
  const html = await response.text();
  if (!html.includes("ftrTable")) {
    throw new Error(`${source.id}: response did not contain the ArcGIS feature table`);
  }
  const file = path.join(OUT_DIR, `${source.id}.html`);
  await fs.writeFile(file, html);
  const meta = {
    source_id: source.id,
    url: source.url,
    fetched_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    bytes: Buffer.byteLength(html),
    sha256: crypto.createHash("sha256").update(html).digest("hex"),
  };
  await fs.writeFile(
    path.join(OUT_DIR, `${source.id}.meta.json`),
    `${JSON.stringify(meta)}\n`,
  );
  console.log(`${source.id}: ${meta.bytes} bytes, sha256 ${meta.sha256.slice(0, 12)}…`);
}

main().catch((error) => {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
