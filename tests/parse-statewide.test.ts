import { describe, expect, it } from "vitest";
import { parseStatewide } from "../src/parse/statewide";

const HTML = `
<div class="print-container">
  <h2><a id="black-bass"></a>Black bass: Largemouth &amp; smallmouth</h2>
  <dl class="inline">
    <dt>Daily Bag:</dt>
    <dd>5 fish for any combination of largemouth and smallmouth bass.</dd>
    <dt>Minimum Length:</dt>
    <dd>14 inches</dd>
    <dt>Also Known As:</dt>
    <dd>Largemouth or smallmouth bass</dd>
  </dl>
</div>
<div class="print-container">
  <h2><a id="gar-alligator"></a>Gar: Alligator</h2>
  <dl class="inline">
    <dt>Daily Bag:</dt>
    <dd>1</dd>
    <dt>Minimum Length:</dt>
    <dd>None</dd>
    <dt>Mandatory Harvest Reporting:</dt>
    <dd>Report all harvested alligator gar within 24 hours.</dd>
  </dl>
</div>
<div class="print-container">
  <h2><a id="paddlefish"></a>Paddlefish</h2>
  <dl class="inline">
    <dt>No harvest allowed</dt>
    <dd></dd>
  </dl>
</div>
`;

const ctx = {
  state: "TX",
  sourceId: "tx-tpwd-freshwater-bag-length-limits",
  effective: { from: "2026-09-01", to: "2027-08-31" },
  verifiedAt: "2026-12-03",
};

describe("parseStatewide", () => {
  const result = parseStatewide(HTML, ctx);

  it("extracts one set per regulation block", () => {
    expect(result.sets.map((set) => set.id)).toEqual([
      "tx-statewide-black-bass",
      "tx-statewide-gar-alligator",
      "tx-statewide-paddlefish",
    ]);
    expect(result.warnings).toEqual([]);
  });

  it("maps bag, size, aliases, and evidence", () => {
    const set = result.sets[0];
    expect(set.species_group).toBe("black_bass");
    expect(set.variants[0].bag).toEqual({ daily: 5, combination_key: "black_bass" });
    expect(set.variants[0].size).toEqual({ min: 14, unit: "in" });
    expect(set.aliases).toEqual(["Largemouth", "smallmouth bass"]);
    expect(set.variants[0].evidence?.length).toBeGreaterThanOrEqual(2);
    expect(set.status).toBe("draft");
    expect(set.verified?.at).toBe("2026-12-03");
  });

  it("keeps reporting and no-harvest rules", () => {
    expect(result.sets[1].variants[0].reporting).toContain("24 hours");
    expect(result.sets[2].variants[0].bag).toEqual({ daily: 0, note: "No harvest allowed" });
  });

  it("does not share the effective object between sets", () => {
    expect(result.sets[0].effective).not.toBe(result.sets[1].effective);
  });
});
