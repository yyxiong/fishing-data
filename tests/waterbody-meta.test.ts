import { describe, expect, it } from "vitest";
import { waterbodyMetaSchema } from "../src/schema";

const base = {
  id: "tx-lake-fork",
  state: "TX",
  name: "Lake Fork",
  official_water_id: "0433",
  type: "reservoir",
  url: "https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0433",
};

describe("waterbodyMetaSchema", () => {
  it("accepts optional county and TPWD region metadata", () => {
    const result = waterbodyMetaSchema.safeParse({
      ...base,
      county: "Hopkins, Rains, and Wood counties",
      region: "Pineywoods",
    });
    expect(result.success).toBe(true);
  });

  it("keeps county and region optional for index-only entries", () => {
    const result = waterbodyMetaSchema.safeParse(base);
    expect(result.success).toBe(true);
  });

  it("rejects a region outside the TPWD Lake Finder taxonomy", () => {
    expect(
      waterbodyMetaSchema.safeParse({ ...base, region: "East Texas" }).success,
    ).toBe(false);
  });

  it("rejects an empty county string", () => {
    expect(waterbodyMetaSchema.safeParse({ ...base, county: "" }).success).toBe(
      false,
    );
  });
});
