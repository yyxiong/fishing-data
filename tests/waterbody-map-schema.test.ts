import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadDataset } from "../src/load";
import {
  topLakesFileSchema,
  waterbodyMapEntrySchema,
  waterbodyMapFileSchema,
} from "../src/schema";
import { writeYaml } from "../src/io";

const verified = { at: "2026-12-08", by: "source check" };
const geo = {
  center: { lat: 32.87, lon: -95.63 },
  bounds: { north: 33.1, south: 32.6, east: -95.4, west: -95.9 },
  source_id: "s1",
  verified,
};

function makeDataset(options: {
  indexExtra?: Record<string, unknown>;
  mapEntry?: Record<string, unknown>;
}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-map-"));
  writeYaml(path.join(dir, "sources", "sources.yml"), {
    sources: [{ id: "s1", publisher: "TPWD", url: "https://example.com/source" }],
  });
  writeYaml(path.join(dir, "species", "species.yml"), {
    species: [{ id: "largemouth-bass", common: "Largemouth Bass", group: "black_bass" }],
  });
  writeYaml(path.join(dir, "states", "tx", "state.yml"), {
    code: "TX",
    slug: "texas",
    name: "Texas",
    agency: "TPWD",
    agency_url: "https://tpwd.texas.gov",
    effective: { from: "2025-09-01", to: "2026-08-31" },
  });
  writeYaml(path.join(dir, "states", "tx", "waterbodies", "index.yml"), {
    state: "TX",
    waterbodies: [
      {
        id: "tx-lake-fork",
        state: "TX",
        name: "Lake Fork",
        official_water_id: "0433",
        type: "reservoir",
        url: "https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0433",
        ...options.indexExtra,
      },
    ],
  });
  if (options.mapEntry) {
    writeYaml(path.join(dir, "states", "tx", "waterbodies", "map.yml"), {
      state: "TX",
      waterbodies: [options.mapEntry],
    });
  }
  return dir;
}

describe("waterbody map schema", () => {
  it("accepts an entry with any single metadata block", () => {
    expect(waterbodyMapEntrySchema.safeParse({ id: "tx-lake-fork", geo }).success).toBe(true);
    expect(
      waterbodyMapEntrySchema.safeParse({
        id: "tx-lake-fork",
        access_points: [
          {
            name: "Ramp",
            kind: "boat_ramp",
            lat: 32.86,
            lon: -95.6,
            source_id: "s1",
            verified,
          },
        ],
      }).success,
    ).toBe(true);
  });

  it("rejects an empty entry", () => {
    expect(waterbodyMapEntrySchema.safeParse({ id: "tx-lake-fork" }).success).toBe(false);
  });

  it("rejects a map file without a state", () => {
    expect(waterbodyMapFileSchema.safeParse({ waterbodies: [{ id: "x", geo }] }).success).toBe(
      false,
    );
  });

  it("rejects duplicate top-lake ids", () => {
    const result = topLakesFileSchema.safeParse({
      state: "TX",
      version: 1,
      selected_at: "2026-12-08",
      waterbodies: [
        { id: "tx-lake-fork", tier: "A", rationale: "popular" },
        { id: "tx-lake-fork", tier: "B", rationale: "popular" },
      ],
    });
    expect(result.success).toBe(false);
  });
});

describe("map overlay loading", () => {
  it("merges map metadata onto the index entry", () => {
    const dir = makeDataset({
      mapEntry: { id: "tx-lake-fork", geo, stocking_note: "Stocking history unavailable." },
    });
    const ds = loadDataset(dir);
    expect(ds.waterbodies.get("tx-lake-fork")?.geo?.center).toEqual({ lat: 32.87, lon: -95.63 });
    expect(ds.waterbodyIndex.get("TX")?.[0]?.geo?.source_id).toBe("s1");
    expect(ds.waterbodyIndex.get("TX")?.[0]?.stocking_note).toBe("Stocking history unavailable.");
  });

  it("rejects map metadata defined inline in the index", () => {
    const dir = makeDataset({
      indexExtra: { geo },
      mapEntry: { id: "tx-lake-fork", geo },
    });
    expect(() => loadDataset(dir)).toThrow(/defines map metadata inline/);
  });

  it("rejects an inline stocking_note", () => {
    const dir = makeDataset({
      indexExtra: { stocking_note: "Note" },
      mapEntry: { id: "tx-lake-fork", geo },
    });
    expect(() => loadDataset(dir)).toThrow(/defines map metadata inline/);
  });

  it("rejects overlay entries that reference unknown waterbodies", () => {
    const dir = makeDataset({
      mapEntry: { id: "tx-missing", geo },
    });
    expect(() => loadDataset(dir)).toThrow(/unknown waterbody tx-missing/);
  });
});
