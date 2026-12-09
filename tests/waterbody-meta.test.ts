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

  it("accepts sourced map, access, stocking, and attractor metadata", () => {
    const result = waterbodyMetaSchema.safeParse({
      ...base,
      geo: {
        center: { lat: 32.87, lon: -95.63 },
        bounds: { north: 33.1, south: 32.6, east: -95.4, west: -95.9 },
        source_id: "tx-tpwd-lake-fork",
        verified: { at: "2026-12-08", by: "source check" },
      },
      access_points: [
        {
          name: "Lake Fork Marina",
          kind: "boat_ramp",
          lat: 32.86,
          lon: -95.6,
          url: "https://example.com/ramp",
          source_id: "tx-tpwd-lake-fork",
          verified: { at: "2026-12-08", by: "source check" },
        },
      ],
      stocking: [
        {
          species_id: "largemouth-bass",
          year: 2026,
          size: "Fingerling",
          count: 125000,
          source_id: "tx-tpwd-stocking",
          verified: { at: "2026-12-08", by: "source check" },
        },
      ],
      attractors: [
        {
          name: "Brush pile 4",
          kind: "brush_pile",
          lat: 32.88,
          lon: -95.62,
          depth_ft: 12,
          source_id: "tx-tpwd-attractors",
          verified: { at: "2026-12-08", by: "source check" },
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("requires source and verification on every map metadata block", () => {
    expect(
      waterbodyMetaSchema.safeParse({
        ...base,
        geo: { center: { lat: 32.87, lon: -95.63 } },
      }).success,
    ).toBe(false);
    expect(
      waterbodyMetaSchema.safeParse({
        ...base,
        access_points: [
          {
            name: "Ramp",
            kind: "boat_ramp",
            lat: 32.86,
            lon: -95.6,
            source_id: "tx-tpwd-lake-fork",
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("rejects coordinates outside the globe and an empty metadata array", () => {
    expect(
      waterbodyMetaSchema.safeParse({
        ...base,
        geo: {
          center: { lat: 95, lon: -95.63 },
          source_id: "tx-tpwd-lake-fork",
          verified: { at: "2026-12-08", by: "source check" },
        },
      }).success,
    ).toBe(false);
    expect(
      waterbodyMetaSchema.safeParse({ ...base, access_points: [] }).success,
    ).toBe(false);
  });

  it("rejects a center outside the supplied bounds", () => {
    expect(
      waterbodyMetaSchema.safeParse({
        ...base,
        geo: {
          center: { lat: 34, lon: -95.63 },
          bounds: { north: 33.1, south: 32.6, east: -95.4, west: -95.9 },
          source_id: "tx-tpwd-lake-fork",
          verified: { at: "2026-12-08", by: "source check" },
        },
      }).success,
    ).toBe(false);
    expect(
      waterbodyMetaSchema.safeParse({
        ...base,
        geo: {
          center: { lat: 32.87, lon: -95.63 },
          bounds: { north: 32.6, south: 33.1, east: -95.4, west: -95.9 },
          source_id: "tx-tpwd-lake-fork",
          verified: { at: "2026-12-08", by: "source check" },
        },
      }).success,
    ).toBe(false);
  });
});
