import { describe, expect, it } from "vitest";
import {
  bagSchema,
  conditionsSchema,
  dateWindow,
  regulationSetSchema,
  sizeSchema,
  stateSchema,
} from "../src/schema";

describe("Minnesota schema support", () => {
  it("accepts absolute date windows and rejects invalid or reversed dates", () => {
    expect(dateWindow.safeParse("2026-05-09..2027-02-28").success).toBe(true);
    expect(dateWindow.safeParse("2024-02-29..2024-03-01").success).toBe(true);
    expect(dateWindow.safeParse("2026-02-30..2026-03-01").success).toBe(false);
    expect(dateWindow.safeParse("2027-02-28..2026-05-09").success).toBe(false);
    expect(dateWindow.safeParse("2026-05-09").success).toBe(false);
  });

  it("allows min alongside a slot but still rejects max", () => {
    const bigSandy = sizeSchema.safeParse({
      min: 14,
      slot_min: 18,
      slot_max: 26,
      slot_min_inclusive: false,
      slot_max_inclusive: true,
      unit: "in",
    });
    expect(bigSandy.success).toBe(true);

    expect(
      sizeSchema.safeParse({ max: 26, slot_min: 18, unit: "in" }).success,
    ).toBe(false);
  });

  it("requires an endpoint for an inclusive slot flag", () => {
    expect(sizeSchema.safeParse({ slot_min: 18, slot_max: 26, slot_min_inclusive: true, unit: "in" }).success).toBe(true);
    expect(sizeSchema.safeParse({ slot_min_inclusive: true, unit: "in" }).success).toBe(false);
    expect(sizeSchema.safeParse({ slot_max_inclusive: true, unit: "in" }).success).toBe(false);
  });

  it("requires an undetermined bag to carry a note and no numeric limits", () => {
    expect(
      bagSchema.safeParse({
        undetermined: true,
        note: "The bag depends on the management zone.",
      }).success,
    ).toBe(true);
    expect(bagSchema.safeParse({ undetermined: true }).success).toBe(false);
    expect(
      bagSchema.safeParse({
        undetermined: true,
        note: "The bag depends on the management zone.",
        daily: 6,
      }).success,
    ).toBe(false);
  });

  it("allows a blocking condition backed by a note only", () => {
    expect(
      conditionsSchema.safeParse({
        date_window: "year_round",
        decision_impact: "blocking",
        note: "Check the official source before keeping a walleye.",
      }).success,
    ).toBe(true);
    expect(conditionsSchema.safeParse({ decision_impact: "blocking" }).success).toBe(false);
  });

  it("accepts a statewide set with a zone", () => {
    const result = regulationSetSchema.safeParse({
      id: "mn-statewide-northern-pike-ne",
      state: "MN",
      scope: "statewide",
      species_id: "northern-pike",
      species_group: "pike",
      zone: { key: "pike-northeast", label: "Northeastern management zone" },
      effective: { from: "2026-03-01", to: "2027-02-28" },
      status: "draft",
      source_id: "mn-revisor-6262-0200",
      variants: [
        {
          id: "mn-statewide-northern-pike-ne:harvest",
          conditions: { date_window: "2026-05-09..2027-02-28" },
          bag: { daily: 2, possession: 2 },
          evidence: [
            {
              field_path: "variants[0].bag.daily",
              quote: "Northeastern management zone. 2",
              locator: "6262.0200 subp. 1 E(1)",
              source_id: "mn-revisor-6262-0200",
            },
          ],
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("requires a URL slug on the state file", () => {
    const base = {
      code: "MN",
      name: "Minnesota",
      agency: "Minnesota Department of Natural Resources",
      agency_url: "https://www.dnr.state.mn.us",
      effective: { from: "2026-03-01", to: "2027-02-28" },
    };
    expect(stateSchema.safeParse({ ...base, slug: "minnesota" }).success).toBe(true);
    expect(stateSchema.safeParse({ ...base, slug: "Minnesota" }).success).toBe(false);
    expect(stateSchema.safeParse(base).success).toBe(false);
  });
});
