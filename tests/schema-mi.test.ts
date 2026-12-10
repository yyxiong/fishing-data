import { describe, expect, it } from "vitest";
import {
  speciesGroup,
  speciesSchema,
  stateSchema,
  statewideFileSchema,
  waterbodyFileSchema,
} from "../src/schema";

describe("Michigan schema support", () => {
  it("accepts the salmon species group", () => {
    expect(speciesGroup.safeParse("salmon").success).toBe(true);
    expect(speciesGroup.safeParse("trout").success).toBe(true);
    expect(
      speciesSchema.safeParse({
        id: "chinook-salmon",
        common: "Chinook Salmon",
        group: "salmon",
      }).success,
    ).toBe(true);
  });

  it("keeps the Michigan license year and possession multiplier", () => {
    const state = {
      code: "MI",
      slug: "michigan",
      name: "Michigan",
      agency: "Michigan Department of Natural Resources",
      agency_url: "https://www.michigan.gov/dnr/things-to-do/fishing/license-info",
      effective: { from: "2026-04-01", to: "2027-03-31" },
      possession_multiplier: 1,
      source_ids: ["mi-dnr-trout-lake-regs", "mi-dnr-license-info"],
    };
    expect(stateSchema.safeParse(state).success).toBe(true);
    expect(
      stateSchema.safeParse({ ...state, possession_multiplier: 0 }).success,
    ).toBe(false);
  });

  it("allows an empty statewide set and a lake-only waterbody file", () => {
    expect(
      statewideFileSchema.safeParse({ state: "MI", sets: [] }).success,
    ).toBe(true);
    expect(
      waterbodyFileSchema.safeParse({
        waterbody: {
          id: "mi-moon-lake",
          state: "MI",
          name: "Moon Lake",
          official_water_id: "L26608",
          type: "lake",
          url: "https://services3.arcgis.com/Jdnp1TjADvSDxMAX/arcgis/rest/services/DNRFisheriesTroutRegsOPENDATA/FeatureServer/2/query?where=MDNRID+%3D+%27L26608%27&f=html",
        },
        sets: [],
      }).success,
    ).toBe(true);
  });
});
