import { describe, expect, it } from "vitest";
import { conditionsSchema } from "../src/schema";

describe("conditions.decision_impact", () => {
  it("accepts advisory and blocking impacts with a restriction", () => {
    expect(
      conditionsSchema.safeParse({
        gear: "Pole and line only.",
        decision_impact: "advisory",
      }).success,
    ).toBe(true);
    expect(
      conditionsSchema.safeParse({
        gear: "Harvest of trout is by artificial lures only.",
        decision_impact: "blocking",
      }).success,
    ).toBe(true);
  });

  it("rejects an impact without a gear, bait, or angler condition", () => {
    const result = conditionsSchema.safeParse({
      date_window: "year_round",
      decision_impact: "blocking",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown impact value", () => {
    expect(
      conditionsSchema.safeParse({
        gear: "Pole and line only.",
        decision_impact: "fatal",
      }).success,
    ).toBe(false);
  });
});
