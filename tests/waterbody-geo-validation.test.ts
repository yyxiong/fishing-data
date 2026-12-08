import { describe, expect, it } from "vitest";
import { loadDataset } from "../src/load";
import { validateDataset } from "../src/validate";

const verified = { at: "2026-12-08", by: "source check" };

describe("waterbody map metadata validation", () => {
  it("rejects unknown sources and species referenced by map metadata", () => {
    const ds = loadDataset();
    const id = "tx-lake-fork";
    const meta = ds.waterbodies.get(id)!;
    ds.waterbodies.set(id, {
      ...meta,
      geo: {
        center: { lat: 32.87, lon: -95.63 },
        source_id: "missing-source",
        verified,
      },
      access_points: [
        {
          name: "Ramp",
          kind: "boat_ramp",
          lat: 32.86,
          lon: -95.6,
          source_id: "missing-source",
          verified,
        },
      ],
      stocking: [
        {
          species_id: "missing-species",
          date: "2026-04-01",
          source_id: "missing-source-2",
          verified,
        },
      ],
      attractors: [
        {
          name: "Reef",
          kind: "reef",
          lat: 32.88,
          lon: -95.62,
          source_id: "missing-source-3",
          verified,
        },
      ],
    });

    const issues = validateDataset(ds);
    const errors = issues.filter((issue) => issue.level === "error");
    expect(errors).toHaveLength(5);
    expect(errors.map((issue) => issue.message)).toEqual(
      expect.arrayContaining([
        "unknown source missing-source",
        "unknown source missing-source-2",
        "unknown source missing-source-3",
        "unknown species missing-species",
      ]),
    );
  });
});
