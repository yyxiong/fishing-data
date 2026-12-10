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

  it("extracts Minnesota slot-release, aggregate, and one-over wording", () => {
    const claims = numericClaims(
      "All walleye in possession or under control must be less than 18 inches in length or greater than 26 inches in length. All walleye that are 18 to 26 inches in length, inclusive, must be immediately returned to the water. A person's possession and daily limit for walleye and sauger is six in the aggregate, of which not more than four may be walleye and not more than one walleye may be over 26 inches in length.",
    );
    expect(claims).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ dimension: "size", field: "slot_min", value: 18 }),
        expect.objectContaining({ dimension: "size", field: "slot_max", value: 26 }),
        expect.objectContaining({ dimension: "bag", field: "daily", value: 6 }),
        expect.objectContaining({ dimension: "bag", field: "possession", value: 6 }),
        expect.objectContaining({ dimension: "bag", field: "note", value: 4 }),
        expect.objectContaining({ dimension: "bag", field: "note", value: 26 }),
      ]),
    );
  });

  it("extracts Michigan DPL, trout, salmon, and species-code rows", () => {
    const claims = numericClaims(
      "One (1) trout, 15 in or greater. Three (3) trout in any combination. 5 fish in any combination. No more than 3 trout 15 in or greater. No more than 5 fish of any one species. Up to 5 salmon. No more than 1 Lake Trout. BKT:10 BNT:12",
    );
    expect(claims).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ dimension: "bag", field: "daily", value: 1 }),
        expect.objectContaining({ dimension: "bag", field: "note", value: 3 }),
        expect.objectContaining({ dimension: "bag", field: "note", value: 5 }),
        expect.objectContaining({ dimension: "bag", field: "note", value: 15 }),
        expect.objectContaining({ dimension: "bag", field: "daily", value: 5 }),
        expect.objectContaining({ dimension: "size", field: "min", value: 10 }),
        expect.objectContaining({ dimension: "size", field: "min", value: 12 }),
      ]),
    );
    expect(
      claims.filter(
        (claim) => claim.dimension === "size" && claim.field === "min",
      ),
    ).toHaveLength(2);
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

  it("accepts a Big Sandy minimum-plus-slot variant against its source quote", () => {
    const bigSandy = {
      size: {
        min: 14,
        slot_min: 18,
        slot_max: 26,
        slot_min_inclusive: false,
        slot_max_inclusive: true,
      },
      bag: { daily: 6, possession: 6, note: "The limit may include one walleye over 26 inches." },
    };
    const result = auditNumericClaims(
      bigSandy,
      "All walleye in possession must be 14 to 18 inches in length, inclusive. All walleye that are less than 14 inches in length or greater than 18 inches in length must be immediately returned to the water, except a person's daily and possession limit may include one walleye over 26 inches in length.",
      [bigSandy],
    );
    expect(result.unexplained).toEqual([]);
  });

  it("accepts an inclusive Minnesota slot and aggregate bag against their quotes", () => {
    const namakan = {
      size: { slot_min: 18, slot_max: 26, slot_min_inclusive: true, slot_max_inclusive: true },
      bag: { daily: 6, possession: 6, note: "Not more than 4 may be walleye." },
    };
    const result = auditNumericClaims(
      namakan,
      "All walleye in possession or under control must be less than 18 inches in length or greater than 26 inches in length. A person's possession and daily limit for walleye and sauger is six in the aggregate, of which not more than four may be walleye.",
      [namakan],
    );
    expect(result.unexplained).toEqual([]);
  });

  it("accepts an aggregate daily quote when a source-backed possession exception lowers possession", () => {
    const milleLacs = {
      bag: { daily: 6, possession: 1, possession_exception: true },
    };
    const quote = "A. Largemouth and smallmouth bass. 6 in aggregate.";
    expect(auditNumericClaims(milleLacs, quote, [milleLacs]).unexplained).toEqual(
      [],
    );
    expect(
      auditNumericClaims(
        { bag: { daily: 6, possession: 1 } },
        quote,
        [{ bag: { daily: 6, possession: 1 } }],
      ).unexplained.map((claim) => claim.field),
    ).toEqual(["possession"]);
  });

  it("reads numeric fields and ignores null", () => {
    expect(fieldValue({ size: { min: null } }, "min")).toBeUndefined();
    expect(fieldValue({ bag: { daily: 5 } }, "daily")).toBe(5);
  });
});
