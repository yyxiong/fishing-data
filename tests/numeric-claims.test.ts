import { describe, expect, it } from "vitest";
import {
  auditNumericClaims,
  fieldValue,
  numericClaims,
} from "../.qoder/skills/fetch-verify-regulations/scripts/numeric-claims";

describe("numericClaims", () => {
  it("extracts slots, minimums, daily bags, and comma-separated possession limits", () => {
    const claims = numericClaims(
      "For largemouth bass, length limit is a 14-21” slot. For red drum, minimum length = 20 inches. Daily bag limit for gizzard and threadfin shad = 500 in any combination. Possession limit = 1,000.",
    );
    expect(claims).toEqual(
      expect.arrayContaining([
        { dimension: "size", field: "slot_min", value: 14, label: "slot minimum" },
        { dimension: "size", field: "slot_max", value: 21, label: "slot maximum" },
        { dimension: "size", field: "min", value: 20, label: "minimum length" },
        { dimension: "bag", field: "daily", value: 500, label: "daily bag" },
        { dimension: "bag", field: "possession", value: 1000, label: "possession limit" },
      ]),
    );
  });

  it("does not treat 'no minimum length' or sublimit thresholds as numeric claims", () => {
    expect(numericClaims("There is no minimum length limit. No more than 5 may be 30 inches or greater.")).toEqual([]);
  });

  it("treats a combined daily/possession figure as both fields", () => {
    const claims = numericClaims(
      "For flathead catfish, minimum length limit = 18 inches; daily bag and possession limit = 10.",
    );
    expect(claims).toEqual(
      expect.arrayContaining([
        { dimension: "bag", field: "daily", value: 10, label: "daily bag" },
        { dimension: "bag", field: "possession", value: 10, label: "possession limit" },
      ]),
    );
  });
});

describe("auditNumericClaims", () => {
  const variant = {
    size: { min: 18 },
    bag: { daily: 10, possession: 10 },
  };

  it("accepts claims that match the variant fields", () => {
    const result = auditNumericClaims(
      variant,
      "For flathead catfish, minimum length limit = 18 inches; daily bag and possession limit = 10.",
      [variant],
    );
    expect(result.checked).toBeGreaterThan(0);
    expect(result.unexplained).toEqual([]);
  });

  it("distinguishes daily from possession fields", () => {
    const result = auditNumericClaims(
      { ...variant, bag: { daily: 11, possession: 10 } },
      "daily bag and possession limit = 10.",
      [],
    );
    expect(result.unexplained.map((claim) => claim.field)).toEqual(["daily"]);
  });

  it("allows a shared multi-species quote when another variant in the file explains the number", () => {
    const largemouth = { size: { slot_min: 14, slot_max: 18 } };
    const result = auditNumericClaims(
      { size: { min: null } },
      "For largemouth bass, length limit is a 14-18” slot.",
      [largemouth],
    );
    expect(result.unexplained).toEqual([]);
  });

  it("reports a claim no field in the file matches", () => {
    const result = auditNumericClaims(
      variant,
      "For flathead catfish, minimum length limit = 20 inches.",
      [variant],
    );
    expect(result.unexplained).toEqual([
      { dimension: "size", field: "min", value: 20, label: "minimum length" },
    ]);
  });

  it("reads numeric fields and ignores null", () => {
    expect(fieldValue({ size: { min: null } }, "min")).toBeUndefined();
    expect(fieldValue({ bag: { daily: 5 } }, "daily")).toBe(5);
  });
});
