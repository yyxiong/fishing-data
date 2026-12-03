import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildDataset } from "../src/build";
import { loadDataset } from "../src/load";
import { validateDataset } from "../src/validate";

describe("dataset", () => {
  it("validates the checked-in TX data", () => {
    const issues = validateDataset(loadDataset());
    expect(issues).toEqual([]);
  });

  it("builds deterministic JSON with drafts when requested", () => {
    const ds = loadDataset();
    const first = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-a-"));
    const second = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-b-"));

    const result = buildDataset(ds, { includeDraft: true, outDir: first });
    buildDataset(ds, { includeDraft: true, outDir: second });

    expect(result.files).toEqual(["changelog.json", "index.json", "states/tx.json"]);

    const index = JSON.parse(fs.readFileSync(path.join(first, "index.json"), "utf8"));
    expect(index.counts.states).toBe(1);
    expect(index.counts.sets).toBe(ds.setEntries.length);

    const state = JSON.parse(fs.readFileSync(path.join(first, "states/tx.json"), "utf8"));
    expect(state.statewide.length).toBeGreaterThan(0);
    const lakeFork = state.waterbodies.find(
      (entry: { waterbody: { id: string } }) => entry.waterbody.id === "tx-lake-fork",
    );
    expect(lakeFork.sets.some((set: { status: string }) => set.status === "published")).toBe(false);

    for (const file of result.files) {
      expect(fs.readFileSync(path.join(first, file), "utf8")).toBe(
        fs.readFileSync(path.join(second, file), "utf8"),
      );
    }
  });

  it("omits drafts by default", () => {
    const ds = loadDataset();
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-published-"));
    buildDataset(ds, { outDir: out });
    const state = JSON.parse(fs.readFileSync(path.join(out, "states/tx.json"), "utf8"));
    expect(state.statewide).toEqual([]);
    expect(state.waterbodies.every((entry: { sets: unknown[] }) => entry.sets.length === 0)).toBe(
      true,
    );
  });
});
