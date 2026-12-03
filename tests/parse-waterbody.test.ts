import { describe, expect, it } from "vitest";
import { parseWaterbody } from "../src/parse/waterbody";

const HTML = `
<html><body>
<h1>Fishing Regulations for Test Lake</h1>
<div id="maincontent">
  <dl>
    <dt>Crappie</dt>
    <dd>
      <p>For black and white crappie caught from December 1 through the last day of February, there is no minimum length limit and all crappie caught must be retained.</p>
      <p>From March through November, minimum length is 10 inches.</p>
    </dd>
    <dt>Carp</dt>
    <dd><p>There is no minimum length limit or daily bag limit for common carp.</p></dd>
  </dl>
</div>
</body></html>
`;

const ctx = {
  state: "TX",
  sourceId: "tx-tpwd-waterbody",
  effective: { from: "2026-09-01", to: "2027-08-31" },
  url: "https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=9999",
  waterbodyId: "tx-test-lake",
  officialWaterId: "9999",
  verifiedAt: "2026-12-03",
};

describe("parseWaterbody", () => {
  const result = parseWaterbody(HTML, ctx);

  it("extracts a waterbody and one draft set per section", () => {
    expect(result.waterbody).toMatchObject({
      id: "tx-test-lake",
      state: "TX",
      name: "Test Lake",
      official_water_id: "9999",
    });
    expect(result.sets.map((set) => set.id)).toEqual([
      "tx-test-lake-crappie",
      "tx-test-lake-carp",
    ]);
    expect(result.sets.every((set) => set.status === "draft")).toBe(true);
  });

  it("captures seasonal prose without inventing numeric limits", () => {
    const crappie = result.sets[0].variants[0];
    expect(crappie.conditions).toEqual({
      note: "Seasonal windows: 12-01..02-last, 03-01..11-last",
    });
    expect(crappie.size).toBeUndefined();
    expect(crappie.bag).toBeUndefined();
    expect(crappie.notes).toContain("all crappie caught must be retained");
    expect(result.warnings.some((warning) => warning.includes("manual variant split"))).toBe(true);
  });

  it("keeps full prose as evidence", () => {
    expect(result.sets[0].variants[0].evidence?.[0]).toMatchObject({
      field_path: "variants[0].notes",
      locator: "Test Lake > Crappie > dd",
    });
    expect(result.sets[0].variants[0].evidence?.[0].quote).toContain("minimum length is 10 inches");
  });
});
