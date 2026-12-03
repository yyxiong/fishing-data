import { describe, expect, it } from "vitest";
import {
  findSeasonWindows,
  inferSpeciesGroup,
  parseAliases,
  parseCombination,
  parseDailyBag,
  parseLength,
} from "../src/parse/text";

describe("parseLength", () => {
  it("parses slots with en dashes and curly quotes", () => {
    expect(parseLength("16–24” slot")).toEqual({ kind: "slot", slot_min: 16, slot_max: 24 });
  });

  it("parses single minimum lengths", () => {
    expect(parseLength("14 inches")).toEqual({ kind: "min", min: 14 });
  });

  it("recognizes no-minimum variants", () => {
    expect(parseLength("No Limit")).toEqual({ kind: "none" });
    expect(parseLength("None")).toEqual({ kind: "none" });
  });
});

describe("parseDailyBag", () => {
  it("parses a leading count and parenthetical note", () => {
    expect(parseDailyBag("25 (in any combination - only 10 can be 20 inches or greater)")).toEqual({
      daily: 25,
      note: "in any combination - only 10 can be 20 inches or greater",
    });
  });

  it("handles no-harvest and no-limit rules", () => {
    expect(parseDailyBag("No harvest allowed")).toEqual({ daily: 0, note: "No harvest allowed" });
    expect(parseDailyBag("No limit")).toEqual({ daily: null, note: "No limit" });
  });
});

describe("parseCombination", () => {
  it("resolves species groups before generic hybrids", () => {
    expect(parseCombination("Catfish: Channel, blue, their hybrids 25 in any combination")).toBe(
      "channel_catfish",
    );
    expect(parseCombination("Crappie: White, black, their hybrids 25 in any combination")).toBe(
      "crappie",
    );
    expect(parseCombination("Striped & Hybrid Striped bass 5 in any combination")).toBe(
      "striped_bass",
    );
  });

  it("ignores pages without combination language", () => {
    expect(parseCombination("Daily Bag: 5")).toBeUndefined();
  });
});

describe("inferSpeciesGroup", () => {
  it("does not confuse catfish or crappie hybrids with temperate bass", () => {
    expect(inferSpeciesGroup("Catfish: Channel, blue, their hybrids & subspecies")).toBe("catfish");
    expect(inferSpeciesGroup("Crappie: White, black, their hybrids & subspecies")).toBe("crappie");
  });
});

describe("parseAliases", () => {
  it("splits on 'or' and commas", () => {
    expect(parseAliases("Palmetto or Sunshine bass, hybrid")).toEqual([
      "Palmetto",
      "Sunshine bass",
      "hybrid",
    ]);
  });
});

describe("findSeasonWindows", () => {
  it("captures explicit start and end days", () => {
    expect(findSeasonWindows("from December 1 through the last day of February")).toEqual([
      { start: "12-01", end: "02-last" },
    ]);
  });

  it("captures month-only ranges", () => {
    expect(findSeasonWindows("From March through November, minimum length is 10 inches.")).toEqual([
      { start: "03-01", end: "11-last" },
    ]);
  });

  it("returns every window in a seasonal paragraph", () => {
    const windows = findSeasonWindows(
      "From December 1 through the last day of February there is no limit. From March through November the minimum is 10 inches.",
    );
    expect(windows).toEqual([
      { start: "12-01", end: "02-last" },
      { start: "03-01", end: "11-last" },
    ]);
  });
});
