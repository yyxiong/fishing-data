import { describe, expect, it } from "vitest";
import {
  auditHtml,
  compareSpecies,
  numericTokens,
  pageType,
  sectionCategory,
  sectionFingerprint,
  speciesIds,
} from "../src/audit/coverage";
import type { WaterbodyMeta } from "../src/schema";

const META: WaterbodyMeta = {
  id: "tx-test-lake",
  state: "TX",
  name: "Test Lake",
  official_water_id: "9999",
  type: "lake",
  url: "https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=9999",
};

const HTML = `
<html><body>
<div id="maincontent">
  <dl>
    <dt>Black bass</dt>
    <dd><p>For largemouth bass, length limit is a 14-21" slot. Bass 14 inches and less or 21 inches or greater may be retained. Only one bass 21 inches or greater may be retained. Daily bag limit for all black bass species is 5 in any combination.</p></dd>
    <dt>Catfish</dt>
    <dd><p>For channel and blue catfish, 25 (in any combination - only 10 can be 20 inches or greater in length). For flathead catfish, minimum length = 18 inches and daily bag limit = 5.</p></dd>
    <dt>Note:</dt>
    <dd><p>Zebra mussels have been found in this reservoir.</p></dd>
  </dl>
</div>
</body></html>
`;

const BASELINE = new Map([
  [
    "black_bass",
    { numbers: new Set([5, 14]), flags: new Set(["no_min"]) },
  ],
  [
    "catfish",
    { numbers: new Set([5, 10, 18, 20, 25]), flags: new Set(["no_min", "sublimit"]) },
  ],
]);

describe("coverage audit", () => {
  it("classifies headings and page types", () => {
    expect(sectionCategory("Black bass")).toBe("black_bass");
    expect(sectionCategory("Striped bass and their Hybrids")).toBe("striped_bass");
    expect(sectionCategory("Note:")).toBe("note");
    expect(pageType(META)).toBe("waterbody");
    expect(
      pageType({ ...META, id: "tx-state-parks", name: "State Parks", official_water_id: "spk0" }),
    ).toBe("group");
    expect(
      pageType({
        ...META,
        id: "tx-abilene-state-park-lake",
        name: "Abilene State Park Lake",
        official_water_id: "0001",
      }),
    ).toBe("waterbody");
  });

  it("extracts unique numeric tokens without phone or road-number noise", () => {
    expect(numericTokens("14-21 in, 5 fish, 24 hours, 14 in")).toEqual([5, 14, 21, 24]);
    expect(
      numericTokens("contact (903) 681-0550; FM Road 3278; possession limit = 1,000"),
    ).toEqual([1000]);
  });

  it("flags sections whose rules differ from the statewide baseline", () => {
    const result = auditHtml(META, HTML, BASELINE);
    expect(result.sections).toBe(3);
    expect(result.rule_sections).toBe(2);
    expect(result.note_sections).toBe(1);
    expect(result.recognized_sections).toBe(2);
    expect(result.baseline_like_sections).toBe(1);
    expect(result.local_sections).toHaveLength(1);

    const blackBass = result.local_sections[0];
    expect(blackBass.category).toBe("black_bass");
    expect(blackBass.extra_numbers).toEqual([21]);
    expect(blackBass.local_flags).toContain("slot");
    expect(blackBass.local_flags).toContain("sublimit");
  });

  it("collects and compares authored versus parsed species coverage", () => {
    const authored = speciesIds([
      { species_id: "largemouth-bass" },
      { species_id: "catfish-channel", covers_species_ids: ["catfish-blue"] },
    ]);
    expect(authored).toEqual(["catfish-blue", "catfish-channel", "largemouth-bass"]);

    expect(
      compareSpecies(["largemouth-bass"], ["crappie", "largemouth-bass"]),
    ).toEqual({ missing: ["crappie"], extra: [] });
    expect(compareSpecies(["crappie", "largemouth-bass"], ["largemouth-bass"])).toEqual({
      missing: [],
      extra: ["crappie"],
    });
  });

  it("produces stable fingerprints", () => {
    expect(sectionFingerprint("black_bass", [5, 14, 21], ["slot"])).toBe(
      sectionFingerprint("black_bass", [5, 14, 21], ["slot"]),
    );
    expect(sectionFingerprint("black_bass", [5, 14, 21], ["slot"])).not.toBe(
      sectionFingerprint("black_bass", [5, 14], ["slot"]),
    );
  });
});
