import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";

const ROOT = process.cwd();
const args = process.argv.slice(2);

function arg(name: string): string | undefined {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

const state = (arg("--state") ?? "tx").toLowerCase();
const water = arg("--water");

if (!water) {
  console.error("Usage: tsx .qoder/skills/fetch-verify-regulations/scripts/show-source-sections.ts --water <official_water_id> [--state tx]");
  process.exit(2);
}

const rawFile = path.join(ROOT, "raw", state, "waterbodies", `${water}.html`);
const metaFile = rawFile.replace(/\.html$/, ".meta.json");

if (!fs.existsSync(rawFile)) {
  console.error(
    `Missing ${path.relative(ROOT, rawFile)}. Fetch it first:\n  npx tsx src/cli.ts fetch --state ${state} --water ${water}`,
  );
  process.exit(2);
}

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

const $ = cheerio.load(fs.readFileSync(rawFile, "utf8"));
const heading = clean($("h1").first().text());
let dl = $("#maincontent dl").first();
if (!dl.length) dl = $("dl").first();

console.log(`# ${heading || `Waterbody ${water}`}`);
console.log(`# raw: ${path.relative(ROOT, rawFile)}`);
if (fs.existsSync(metaFile)) {
  const meta = JSON.parse(fs.readFileSync(metaFile, "utf8")) as {
    url?: string;
    fetched_at?: string;
    sha256?: string;
  };
  console.log(
    `# source: ${meta.url ?? "unknown"}\n# fetched: ${meta.fetched_at ?? "unknown"}\n# sha256: ${meta.sha256 ?? "unknown"}`,
  );
}

if (!dl.length) {
  console.error("# No <dl> regulation sections found on this page.");
  process.exit(1);
}

let sections = 0;
dl.children("dt").each((_, dt) => {
  const name = clean($(dt).text());
  if (!name) return;
  const dd = $(dt).next("dd");
  if (!dd.length) return;
  sections += 1;
  const paragraphs = dd
    .find("p")
    .map((__, p) => clean($(p).text()))
    .get()
    .filter(Boolean);
  const prose = paragraphs.length ? paragraphs.join("\n") : clean(dd.text());
  console.log(`\n## ${name}`);
  console.log(prose || "(empty section)");
});

if (sections === 0) {
  console.error("# No regulation sections found.");
  process.exit(1);
}

console.log(`\n# ${sections} sections`);
