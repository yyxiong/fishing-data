import { describe, expect, it } from "vitest";
import { parseWaterbody } from "../src/parse/waterbody";

const ctx = {
  state: "TX",
  sourceId: "tx-tpwd-waterbody",
  effective: { from: "2026-09-01", to: "2027-08-31" },
  url: "https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=9999",
  waterbodyId: "tx-test-lake",
  officialWaterId: "9999",
  verifiedAt: "2026-12-03",
};

function page(sections: string): string {
  return `<html><body><h1>Fishing Regulations for Test Lake</h1><div id="maincontent"><dl>${sections}</dl></div></body></html>`;
}

describe("parseWaterbody", () => {
  it("splits seasonal crappie into structured variants", () => {
    const result = parseWaterbody(
      page(`
        <dt>Crappie</dt>
        <dd>
          <p>For black and white crappie caught from December 1 through the last day of February, there is no minimum length limit and all crappie caught must be retained.</p>
          <p>From March through November, minimum length is 10 inches.</p>
          <p>Year-round daily bag limit is 25 crappie in any combination.</p>
        </dd>
        <dt>Carp</dt>
        <dd><p>There is no minimum length limit or daily bag limit for common carp.</p></dd>
      `),
      ctx,
    );

    expect(result.sets.map((set) => set.id)).toEqual([
      "tx-test-lake-crappie",
      "tx-test-lake-common-carp",
    ]);
    const crappie = result.sets[0];
    expect(crappie.variants).toHaveLength(2);
    expect(crappie.variants[0]).toMatchObject({
      conditions: { date_window: "12-01..02-last" },
      size: { min: null, unit: "in" },
      bag: { daily: 25, must_retain: true },
    });
    expect(crappie.variants[1]).toMatchObject({
      conditions: { date_window: "03-01..11-last" },
      size: { min: 10, unit: "in" },
      bag: { daily: 25 },
    });
    expect(crappie.variants[0].evidence?.[0]).toMatchObject({
      field_path: "variants[0].size",
      locator: "Test Lake > Crappie > dd",
    });
    expect(crappie.variants[0].evidence?.[0].quote).toContain(
      "December 1 through the last day of February",
    );
    expect(result.sets[1].variants[0].bag).toMatchObject({
      daily: null,
      note: "No limit",
    });
  });

  it("models a general all-species bag note without leaving catch-and-release species in the general rule", () => {
    const result = parseWaterbody(
      page(`
        <dt>Note:</dt>
        <dd><p>Daily bag limit of 5 fish (all species combined, excluding species listed as catch and release only), No minimum length limits.</p></dd>
        <dt>Gear restrictions</dt>
        <dd><p>Fishing is by pole and line only. Anglers may use no more than two poles while fishing.</p></dd>
        <dt>Black bass</dt>
        <dd><p>Catch and release only for largemouth bass.</p></dd>
      `),
      ctx,
    );

    const largemouth = result.sets.filter((set) => set.species_id === "largemouth-bass");
    expect(largemouth).toHaveLength(1);
    expect(largemouth[0].variants[0].bag).toMatchObject({
      daily: 0,
      note: "Catch and release only.",
    });
    const smallmouth = result.sets.find((set) => set.species_id === "smallmouth-bass");
    expect(smallmouth?.variants[0]).toMatchObject({
      size: { min: null, unit: "in" },
      bag: { daily: 5, combination_key: "all_species" },
    });
    expect(smallmouth?.variants[0].conditions.gear).toContain("pole and line only");
    expect(result.sets).toHaveLength(22);
    expect(result.page_notes.map((note) => note.category)).toEqual([
      "general_bag",
      "gear",
    ]);
  });

  it("structures black bass and catfish sublimits and attaches informational notes", () => {
    const result = parseWaterbody(
      page(`
        <dt>Note:</dt>
        <dd><p>Zebra mussels have been found in this reservoir.</p></dd>
        <dt>Black bass</dt>
        <dd><p>For largemouth and smallmouth bass, minimum length limit = 14 inches. No minimum length limit for Alabama, Guadalupe, and spotted bass. Daily bag limit for all black bass species is 5 in any combination.</p></dd>
        <dt>Catfish</dt>
        <dd><p>For blue and channel catfish, no minimum length limit; daily bag and possession limit = 25 blue and channel catfish in any combination. In the 25-fish bag, no more than 5 fish 20 inches or greater in length may be retained, and no more than 1 of those can be 30 inches or longer. For flathead catfish, minimum length = 18 inches and daily bag = 5.</p></dd>
        <dt>Sunfish</dt>
        <dd><p>There is no minimum length or daily bag limit on bluegill, redear, warmouth or other species of sunfish.</p></dd>
      `),
      ctx,
    );

    expect(result.sets.filter((set) => set.species_group === "black_bass")).toHaveLength(3);
    expect(result.sets.find((set) => set.species_id === "largemouth-bass")?.variants[0].size).toEqual({
      min: 14,
      unit: "in",
    });
    expect(
      result.sets.find((set) => set.species_id === "spotted-bass")?.covers_species_ids,
    ).toEqual(["guadalupe-bass", "alabama-bass"]);

    const channel = result.sets.find((set) => set.species_id === "catfish-channel");
    expect(channel?.covers_species_ids).toEqual(["catfish-blue"]);
    expect(channel?.variants[0]).toMatchObject({
      size: { min: null, unit: "in" },
      bag: {
        daily: 25,
        possession: 25,
        combination_key: "channel_catfish",
        note: "In the 25-fish bag, no more than 5 fish 20 inches or greater in length may be retained, and no more than 1 of those can be 30 inches or longer.",
      },
    });
    expect(result.sets.find((set) => set.species_id === "catfish-flathead")?.variants[0]).toMatchObject({
      size: { min: 18, unit: "in" },
      bag: { daily: 5 },
    });
    expect(result.sets.find((set) => set.species_id === "sunfish")?.variants[0].bag).toMatchObject({
      daily: null,
      note: "No limit",
    });
    expect(
      result.sets.find((set) => set.species_id === "largemouth-bass")?.variants[0].notes,
    ).toContain("Zebra mussels");
  });

  it("captures slot limits and one-fish-over-slot sublimits", () => {
    const result = parseWaterbody(
      page(`
        <dt>Black bass</dt>
        <dd><p>For largemouth bass, length limit is a 14-21” slot. Bass 14 inches and less or 21 inches or greater in length may be retained. Only one bass 21 inches or greater may be retained. For smallmouth bass (if present), minimum length limit = 14 inches. No minimum length limit on Alabama, Guadalupe, and spotted bass (if present.) Daily bag limit for all black bass species is 5 in any combination.</p></dd>
      `),
      ctx,
    );

    const largemouth = result.sets.find((set) => set.species_id === "largemouth-bass");
    expect(largemouth?.variants[0].size).toEqual({
      slot_min: 14,
      slot_max: 21,
      unit: "in",
    });
    expect(largemouth?.variants[0].bag?.note).toContain(
      "Only one bass 21 inches or greater may be retained.",
    );
    expect(
      result.sets.find((set) => set.species_id === "smallmouth-bass")?.variants[0].size,
    ).toEqual({ min: 14, unit: "in" });
  });

  it("parses 'minimum length is' and keeps largemouth-only sublimits off other bass", () => {
    const result = parseWaterbody(
      page(`
        <dt>Black bass</dt>
        <dd><p>For largemouth bass there is no minimum length limit, only two largemouth bass less than 18 inches may be retained each day. For smallmouth bass (if present), minimum length is 14 inches. No minimum length limit on Alabama, Guadalupe and spotted bass. Daily bag limit for all black bass species is 5 in any combination.</p></dd>
      `),
      ctx,
    );

    const largemouth = result.sets.find((set) => set.species_id === "largemouth-bass");
    const smallmouth = result.sets.find((set) => set.species_id === "smallmouth-bass");
    expect(smallmouth?.variants[0].size).toEqual({ min: 14, unit: "in" });
    expect(largemouth?.variants[0].bag?.note).toContain("only two largemouth bass");
    expect(smallmouth?.variants[0].bag?.note).toBeUndefined();
  });

  it("models every sibling dd zone under one heading", () => {
    const result = parseWaterbody(
      page(`
        <dt>Trout</dt>
        <dd>
          <strong>Outside special trout zones</strong>
          <p>For rainbow and brown trout, their hybrids and subspecies, there is no minimum length and daily bag limit = 5 trout in any combination.</p>
        </dd>
        <dd>
          <strong>Trout Zone 1</strong>
          <p>For rainbow and brown trout, length limit is a 12-18 inch slot. Daily bag = 5 trout and only one trout 18 inches or longer may be retained. Harvest of trout is by artificial lures only.</p>
        </dd>
        <dd>
          <strong>Trout Zone 2</strong>
          <p>For rainbow and brown trout, minimum length is 18 inches and daily bag limit is one fish. Harvest of trout is by artificial lures only.</p>
        </dd>
      `),
      ctx,
    );

    expect(result.sets.map((set) => set.id)).toEqual([
      "tx-test-lake-trout-zone-1",
      "tx-test-lake-trout-zone-2",
      "tx-test-lake-trout-zone-3",
    ]);
    expect(result.sets[0].zone).toEqual({
      key: "zone-1",
      label: "Outside special trout zones",
    });
    expect(result.sets[0].variants[0]).toMatchObject({
      conditions: { date_window: "year_round", note: "Outside special trout zones" },
      size: { min: null, unit: "in" },
      bag: { daily: 5 },
    });
    expect(result.sets[1].variants[0].size).toEqual({
      slot_min: 12,
      slot_max: 18,
      unit: "in",
    });
    expect(result.sets[1].variants[0].conditions.gear).toContain("artificial lures only");
    expect(result.sets[1].variants[0].bag?.note).toContain("only one trout");
    expect(result.sets[2].variants[0].size).toEqual({ min: 18, unit: "in" });
    expect(result.sets[2].variants[0].bag?.daily).toBe(1);
  });

  it("merges unlabeled sibling dd blocks into one section instead of inventing zones", () => {
    const result = parseWaterbody(
      page(`
        <dt>Catfish</dt>
        <dd><p>For blue and channel catfish, no minimum length limit; daily bag and possession limit = 50 in any combination.</p></dd>
        <dd><p>For flathead catfish, minimum length limit = 18 inches; daily bag and possession limit = 10.</p></dd>
      `),
      ctx,
    );

    expect(result.sets.map((set) => set.id)).toEqual([
      "tx-test-lake-catfish-channel",
      "tx-test-lake-catfish-flathead",
    ]);
    expect(result.sets[0].zone).toBeUndefined();
    expect(result.sets[1].zone).toBeUndefined();
    expect(result.sets[0].variants[0].bag).toMatchObject({
      daily: 50,
      possession: 50,
      combination_key: "channel_catfish",
    });
    expect(result.sets[1].variants[0]).toMatchObject({
      size: { min: 18, unit: "in" },
      bag: { daily: 10, possession: 10 },
    });
    expect(result.warnings).toEqual([]);
  });

  it("models a labeled May alligator gar closure beside the year-round rule", () => {
    const result = parseWaterbody(
      page(`
        <dt>Gar</dt>
        <dd><p>For alligator gar, daily bag limit is 1 fish of any size. No bag limits on other species of gar.</p></dd>
        <dd>
          <strong>Below Lake Texoma</strong>
          <p>During May, no person shall take alligator gar from, or possess alligator gar while on, the Red River (including Lake Texoma) and all tributaries that drain directly or indirectly to the Red River on the Texas/Oklahoma border in Cooke, Grayson, Fannin, Lamar, Red River, and Bowie counties.</p>
        </dd>
      `),
      ctx,
    );

    expect(result.sets.map((set) => set.id)).toEqual([
      "tx-test-lake-gar-alligator",
      "tx-test-lake-gar-alligator-may-closure",
    ]);
    expect(result.sets[0].zone).toBeUndefined();
    expect(result.sets[1].zone).toBeUndefined();
    expect(result.sets[0].variants[0]).toMatchObject({
      conditions: { date_window: "year_round" },
      bag: { daily: 1 },
    });
    expect(result.sets[1].variants[0]).toMatchObject({
      conditions: { date_window: "05-01..05-last", note: "Below Lake Texoma" },
      bag: { daily: 0 },
    });
    expect(result.sets[1].variants[0].notes).toContain("including Lake Texoma");
  });
});
