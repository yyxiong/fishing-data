import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "raw", "tx", "saltwater");

const SPECIES_PAGES = [
  { id: "drum", url: "https://tpwd.texas.gov/regulations/outdoor-annual/fishing/saltwater-fishing/bag-length-limits/drum-bag-length-limits" },
  { id: "seatrout", url: "https://tpwd.texas.gov/regulations/outdoor-annual/fishing/saltwater-fishing/bag-length-limits/seatrout-bag-length-limits" },
  { id: "flounder", url: "https://tpwd.texas.gov/regulations/outdoor-annual/fishing/saltwater-fishing/bag-length-limits/flounder-bag-length-limits" },
  { id: "cobia", url: "https://tpwd.texas.gov/regulations/outdoor-annual/fishing/saltwater-fishing/bag-length-limits/cobia-bag-length-limits" },
  { id: "sheepshead", url: "https://tpwd.texas.gov/regulations/outdoor-annual/fishing/saltwater-fishing/bag-length-limits/sheepshead-bag-length-limits" },
];

async function main(): Promise<void> {
  await fs.mkdir(OUT_DIR, { recursive: true });

  for (const species of SPECIES_PAGES) {
    console.log(`Fetching ${species.id} from ${species.url}...`);

    const response = await fetch(species.url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; creelwise-data-review/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      throw new Error(`${species.id}: HTTP ${response.status} from ${species.url}`);
    }

    const html = await response.text();
    const file = path.join(OUT_DIR, `${species.id}.html`);
    await fs.writeFile(file, html);

    const meta = {
      source_id: `tx-tpwd-saltwater-${species.id}`,
      url: species.url,
      fetched_at: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
      bytes: Buffer.byteLength(html),
      sha256: crypto.createHash("sha256").update(html).digest("hex"),
    };

    await fs.writeFile(
      path.join(OUT_DIR, `${species.id}.meta.json`),
      `${JSON.stringify(meta)}\n`,
    );

    console.log(`${species.id}: ${meta.bytes} bytes, sha256 ${meta.sha256.slice(0, 12)}…`);
  }

  console.log("\nSaltwater species fetch complete.");
}

main().catch((error) => {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
