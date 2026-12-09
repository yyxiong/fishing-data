import path from "node:path";
import { describe, expect, it } from "vitest";
import { readYaml } from "../src/io";
import { topLakesFileSchema } from "../src/schema";
import { MAP_DATA_DIR } from "../src/map/config";
import {
  attractorKind,
  insideBounds,
  parseCsv,
  parseHabitatCsv,
  parseStockingHtml,
} from "../src/map/parse";
import { stockingSpeciesMapSchema } from "../src/map/schema";

describe("map CSV parsing", () => {
  it("handles quoted fields with commas and escaped quotes", () => {
    const rows = parseCsv('a,b\n"one, two","say ""hi"""\n');
    expect(rows).toEqual([
      ["a", "b"],
      ["one, two", 'say "hi"'],
    ]);
  });

  it("parses habitat CSV rows and skips bad coordinates", () => {
    const csv = [
      "Site,Type_General,Type_Detail,LatDD,LongDD,Waterbody,Installed",
      '1,Brush Pile,"Cedar trees, artificial",32.1,-95.2,Lake Fork,2021',
      "2,Brush Pile,Cedar,not-a-number,-95.2,Lake Fork,2021",
      "",
    ].join("\n");
    const rows = parseHabitatCsv(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      site: "1",
      typeGeneral: "Brush Pile",
      typeDetail: "Cedar trees, artificial",
      lat: 32.1,
      lon: -95.2,
      waterbody: "Lake Fork",
      installed: "2021",
    });
  });
});

describe("stocking HTML parsing", () => {
  it("reads species, year, count, and size from the TPWD table", () => {
    const html = `
      <table><thead><tr><th>Species</th><th>Year</th><th>Number Stocked</th><th>Size</th></tr></thead>
      <tbody><tr>
        <td>Bass, Lone Star</td><td>2026</td><td>518,406</td><td>Fingerling &nbsp;</td>
      </tr></tbody></table>`;
    expect(parseStockingHtml(html)).toEqual([
      { species: "Bass, Lone Star", year: 2026, count: 518406, size: "Fingerling" },
    ]);
  });

  it("ignores rows without a numeric year", () => {
    const html = `<table><tbody><tr><td>Bass</td><td>unknown</td><td>1</td></tr></tbody></table>`;
    expect(parseStockingHtml(html)).toEqual([]);
  });

  it("normalizes size label casing", () => {
    const html = `<table><tbody>
      <tr><td>Bass</td><td>2020</td><td>1</td><td>fingerling</td></tr>
      <tr><td>Bass</td><td>2021</td><td>1</td><td>FINGERLING</td></tr>
      <tr><td>Bass</td><td>2022</td><td>1</td><td>fry</td></tr>
    </tbody></table>`;
    expect(parseStockingHtml(html).map((row) => row.size)).toEqual([
      "Fingerling",
      "Fingerling",
      "Fry",
    ]);
  });
});

describe("attractor classification", () => {
  const row = (typeGeneral: string, typeDetail: string) => ({
    site: "1",
    typeGeneral,
    typeDetail,
    lat: 0,
    lon: 0,
    waterbody: "Lake",
    installed: "",
  });

  it("maps woody structures to brush piles", () => {
    expect(attractorKind(row("Brush Pile", "Cedar trees"))).toBe("brush_pile");
    expect(attractorKind(row("Combination Fish Habitat", "Timber Pile"))).toBe("brush_pile");
  });

  it("maps explicit stone and concrete structures to reefs", () => {
    expect(attractorKind(row("Stone Materials", "Concrete Square"))).toBe("reef");
    expect(attractorKind(row("Concrete", "12 Concrete Structures"))).toBe("reef");
  });

  it("keeps artificial or mixed structures in other", () => {
    expect(attractorKind(row("Artificial Fish Habitat", "PVC Cubes"))).toBe("other");
    expect(attractorKind(row("Artificial Fish Habitat", "Mossback Reef Kit"))).toBe("other");
    expect(attractorKind(row("Artificial", "20 PVC cubes, 10 Reefballs"))).toBe("other");
    expect(attractorKind(row("Brush Pile", "Cedar trees, artificial"))).toBe("other");
  });

  it("maps explicit natural woody structures to brush piles", () => {
    expect(attractorKind(row("Brush Pile", "Cedar trees"))).toBe("brush_pile");
    expect(attractorKind(row("Fish Habitat", "Christmas Trees"))).toBe("brush_pile");
  });
});

describe("map bounds", () => {
  const extent = {
    source_url: "https://example.com",
    fetched_at: "2026-12-09T00:00:00.000Z",
    north: 33,
    south: 32,
    east: -95,
    west: -96,
  };

  it("accepts points inside and slightly outside the bounds", () => {
    expect(insideBounds({ lat: 32.5, lon: -95.5 }, extent)).toBe(true);
    expect(insideBounds({ lat: 32.01, lon: -95.01 }, extent)).toBe(true);
  });

  it("rejects points beyond the tolerance", () => {
    expect(insideBounds({ lat: 32.5, lon: -96.1 }, extent)).toBe(false);
  });
});

describe("stocking species map", () => {
  it("maps the common TPWD labels to catalog species", () => {
    const map = readYaml(
      path.join(MAP_DATA_DIR, "stocking-species.yml"),
      stockingSpeciesMapSchema,
    );
    const lookup = new Map(map.species.map((entry) => [entry.tpwd, entry.species_id]));
    expect(lookup.get("Bass, Largemouth")).toBe("largemouth-bass");
    expect(lookup.get("Bass, Mixed Largemouth")).toBe("largemouth-bass");
    expect(lookup.get("Bass, Palmetto")).toBe("hybrid-striped-bass");
    expect(lookup.get("Bass, Sunshine")).toBe("hybrid-striped-bass");
    expect(lookup.get("Sunfish, Warmouth")).toBe("sunfish");
    expect(lookup.get("Drum, Red")).toBe("red-drum");
  });
});

describe("top-lakes manifest", () => {
  it("lists 20 tier A and 10 tier B waterbodies with unique ids", () => {
    const manifest = readYaml(path.join(MAP_DATA_DIR, "top-lakes.yml"), topLakesFileSchema);
    expect(manifest.waterbodies).toHaveLength(30);
    expect(manifest.waterbodies.filter((entry) => entry.tier === "A")).toHaveLength(20);
    expect(manifest.waterbodies.filter((entry) => entry.tier === "B")).toHaveLength(10);
    expect(new Set(manifest.waterbodies.map((entry) => entry.id)).size).toBe(30);
  });
});
