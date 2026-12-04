import { describe, expect, it } from "vitest";
import { noticeSchema } from "../src/schema";

const base = {
  id: "tx-notice-test",
  state: "TX",
  kind: "closure",
  title: "Test closure",
  summary: "A test closure.",
  effective: { from: "2027-05-01", to: "2027-05-31" },
  scope: "waterbody",
  waterbody_id: "tx-lake-fork",
  source_id: "tx-tpwd-gar-closure",
  evidence: {
    field_path: "notice",
    quote: "Test closure quote.",
    locator: "Test page > notice",
  },
  status: "draft",
} as const;

describe("noticeSchema", () => {
  it("accepts a waterbody closure", () => {
    expect(noticeSchema.safeParse(base).success).toBe(true);
  });

  it("accepts an open-ended statewide emergency order", () => {
    const result = noticeSchema.safeParse({
      ...base,
      kind: "emergency-order",
      scope: "statewide",
      waterbody_id: undefined,
      effective: { from: "2026-10-14" },
      species_ids: ["gar-alligator"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a statewide notice with a waterbody", () => {
    expect(noticeSchema.safeParse({ ...base, scope: "statewide" }).success).toBe(
      false,
    );
  });

  it("rejects a reversed date window", () => {
    expect(
      noticeSchema.safeParse({
        ...base,
        effective: { from: "2027-06-01", to: "2027-05-01" },
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate species ids", () => {
    expect(
      noticeSchema.safeParse({
        ...base,
        species_ids: ["gar-alligator", "gar-alligator"],
      }).success,
    ).toBe(false);
  });
});
