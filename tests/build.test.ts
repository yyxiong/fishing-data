import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildDataset } from "../src/build";
import { loadDataset, type Dataset } from "../src/load";
import type { Notice, RegulationSet } from "../src/schema";
import { validateDataset } from "../src/validate";

function addSyntheticDraft(ds: Dataset): RegulationSet {
  const statewide = ds.statewide.get("TX");
  if (!statewide) throw new Error("TX statewide data missing");
  const base = statewide.sets[0];
  if (!base) throw new Error("TX statewide set missing");
  const draft: RegulationSet = {
    ...base,
    id: `${base.id}:test-draft`,
    status: "draft",
    verified: undefined,
    variants: base.variants.map((variant) => ({
      ...variant,
      id: `${variant.id}:test-draft`,
    })),
  };
  statewide.sets.push(draft);
  ds.setEntries.push({ set: draft, origin: "build.test.ts" });
  return draft;
}

describe("dataset", () => {
  it("validates the checked-in TX data", () => {
    const issues = validateDataset(loadDataset());
    expect(issues).toEqual([]);
  });

  it("builds deterministic JSON including all records when requested", () => {
    const ds = loadDataset();
    const draft = addSyntheticDraft(ds);
    const first = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-a-"));
    const second = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-b-"));

    const result = buildDataset(ds, { includeDraft: true, outDir: first });
    buildDataset(ds, { includeDraft: true, outDir: second });

    expect(result.files).toEqual([
      "changelog.json",
      "index.json",
      "states/mi.json",
      "states/mn.json",
      "states/tx.json",
    ]);

    const index = JSON.parse(fs.readFileSync(path.join(first, "index.json"), "utf8"));
    expect(index.counts.states).toBe(3);
    expect(index.counts.sets).toBe(ds.setEntries.length);
    const txIndex = index.states.find((state: { code: string }) => state.code === "TX");
    expect(txIndex.published).toBe(
      ds.setEntries.filter(
        (entry) => entry.set.state === "TX" && entry.set.status === "published",
      ).length,
    );

    const state = JSON.parse(fs.readFileSync(path.join(first, "states/tx.json"), "utf8"));
    expect(state.statewide.length).toBeGreaterThan(0);
    expect(state.statewide.some((set: RegulationSet) => set.id === draft.id)).toBe(true);
    const lakeFork = state.waterbodies.find(
      (entry: { waterbody: { id: string } }) => entry.waterbody.id === "tx-lake-fork",
    );
    expect(lakeFork.sets.length).toBeGreaterThan(0);

    for (const file of result.files) {
      expect(fs.readFileSync(path.join(first, file), "utf8")).toBe(
        fs.readFileSync(path.join(second, file), "utf8"),
      );
    }
  });

  it("publishes only published notices by default", () => {
    const ds = loadDataset();
    const base: Notice = {
      id: "tx-notice-test-published",
      state: "TX",
      kind: "closure",
      title: "Test closure",
      summary: "Test summary.",
      effective: { from: "2027-05-01", to: "2027-05-31" },
      scope: "statewide",
      species_ids: ["gar-alligator"],
      source_id: "tx-tpwd-gar-closure",
      evidence: {
        field_path: "notices[0]",
        quote: "Harvest is closed from May 1 through May 31.",
        locator: "Test notice",
      },
      status: "published",
      verified: { at: "2026-12-04", by: "source-crosscheck" },
    };
    const draft: Notice = {
      ...base,
      id: "tx-notice-test-draft",
      status: "draft",
      verified: undefined,
    };
    ds.notices.get("TX")?.push(base, draft);

    const publishedOut = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-notices-"));
    buildDataset(ds, { outDir: publishedOut });
    const publishedState = JSON.parse(
      fs.readFileSync(path.join(publishedOut, "states/tx.json"), "utf8"),
    );
    expect(publishedState.notices.map((notice: Notice) => notice.id)).toEqual([
      base.id,
    ]);
    const publishedIndex = JSON.parse(
      fs.readFileSync(path.join(publishedOut, "index.json"), "utf8"),
    );
    expect(publishedIndex.counts.notices).toBe(1);

    const draftOut = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-notices-all-"));
    buildDataset(ds, { includeDraft: true, outDir: draftOut });
    const draftState = JSON.parse(
      fs.readFileSync(path.join(draftOut, "states/tx.json"), "utf8"),
    );
    expect(
      draftState.notices.map((notice: Notice) => notice.id).sort(),
    ).toEqual([draft.id, base.id].sort());
  });

  it("omits drafts by default", () => {
    const ds = loadDataset();
    const draft = addSyntheticDraft(ds);
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "fishing-data-published-"));
    const result = buildDataset(ds, { outDir: out });
    const state = JSON.parse(fs.readFileSync(path.join(out, "states/tx.json"), "utf8"));
    expect(result.draftOmitted).toBeGreaterThan(0);
    expect(state.statewide.some((set: RegulationSet) => set.id === draft.id)).toBe(false);
    expect(state.statewide.every((set: RegulationSet) => set.status === "published")).toBe(
      true,
    );
    expect(
      state.waterbodies.every((entry: { sets: RegulationSet[] }) =>
        entry.sets.every((set) => set.status === "published"),
      ),
    ).toBe(true);
  });
});
