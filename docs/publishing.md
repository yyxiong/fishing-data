# Publishing runbook

How a regulation set moves from `draft` to `published`, and how to keep it that way.

## Gate

A set may be `published` only when all of the following are true:

1. The values were compared field by field against the official source page.
2. Every variant carries at least one evidence quote with a locator.
3. `verified.at` is the review date and `verified.by` names the method.
4. A changelog entry records the publication.
5. `npm run validate` reports no errors.
6. The owner has asked for publication. Public indexing is a separate site-level gate; publishing here does not authorize search indexing.

`verified.by` conventions:

| Value | Meaning |
| --- | --- |
| `source-crosscheck` | Agent-assisted comparison against the official page, recorded in `docs/verification/` |
| `manual-curation` | Human curation without a recorded full comparison |
| `auto-extract` | Machine extraction only; never publish on this label alone |

## Current baseline

| Item | Value |
| --- | --- |
| States | TX (primary), MN, MI |
| TX season | 2026-09-01 to 2027-08-31 |
| MN season | 2026-03-01 to 2027-02-28 (license year under Minn. Stat. 97A.411) |
| MI season | 2026-04-01 to 2027-03-31 (license year; Type A/D/Special harvest 2026-04-25 to 2026-10-31) |
| Published sets | TX: 1,348 (16 statewide + 1,332 local across 101 waterbodies); MN: 17 statewide + 11 waterbody pages; MI: 71 waterbody sets across 10 lakes, 0 statewide. Total: 1,453 |
| Verified | TX 2026-12-03 statewide/curated baseline, 2026-12-04 batch promotion, and 2026-12-10 Sabine zone split; MN and MI 2026-12-10, all `source-crosscheck` |
| Records | `docs/verification/2026-12-03-tx*.md`, `docs/verification/2026-12-04-tx-batch-waterbodies*.md`, `docs/verification/2026-12-04-tx-curated-coverage-gaps.md`, `docs/verification/2026-12-10-tx-sabine-river-zones.md`, `docs/verification/2026-12-10-mn.md`, `docs/verification/2026-12-10-mi.md` |
| Waterbodies with local rules | TX: 101; MN: 11; MI: 10 |
| Index-only waterbodies | TX: 3 (Southeast Texas group, State Parks, Sections of Rivers within State Parks); MN: 0 in v1; MI: 0 in v1 |

## Season review schedule

The current Texas season runs **2026-09-01 through 2027-08-31**. Review is due **2027-07-31**, one month before expiry. A durable one-shot reminder is scheduled for that date.

Before the window closes:

1. Re-fetch the TPWD statewide bag/length page, the exceptions index, the executive orders index, the alligator gar closure page, and all published waterbody pages.
2. Run `npm run verify:data` and diff the parsed values against the committed YAML.
3. Apply changes as YAML edits with a `correction` or `rule-change` changelog entry and a verification record.
4. Run the data gate (`typecheck`, `test`, `validate`, `build`), then the site gate (`sync:data:published`, `check`, `test`, `build`, `test:e2e`).
5. Only after owner approval, publish, push, and deploy.

Do not let the site run past 2027-08-31 on stale rules without re-verifying the effective window.

The Minnesota license year runs **2026-03-01 through 2027-02-28**, with seasons computed from the 2026 Memorial Day and the first Saturday in June. Review is due **2027-01-31**. Re-fetch `npm run fetch:mn`, confirm the Revisor pages still publish the same subparts, recompute the next license-year windows, and recalculate strike dates before extending `effective.to`.

The Michigan license year runs **2026-04-01 through 2027-03-31**, and Type A/D/Special harvest runs **2026-04-25 through 2026-10-31**. Review is due **2027-02-28**. Re-fetch `npm run fetch:mi`, rerun the generic evidence gate and `npm run verify:mi`, confirm the 10 MDNRIDs are still active, and recompute the last Saturday in April before extending the window. Do not scrape `michigan.gov` to work around its `403`; the ArcGIS layer and the link-only license page are the supported sources.

Some sets also carry an optional `zone: { key, label }` block when the official rule gives different limits for different management zones or reaches. Zones were originally waterbody-only; statewide zones are now allowed for states such as Minnesota whose bass and northern pike rules are defined by zone. When a species has more than one zone and no waterbody-specific set narrows it down, the keeper checker requires the user to pick a zone instead of merging conflicting rules. Never infer a waterbody-to-zone assignment that the source does not state.

## Procedure

The full accuracy method is in [`docs/fetch-verify-methodology.md`](./fetch-verify-methodology.md). Work from the repo root. Do not skip the diff review.

```bash
# 0. Snapshot or re-check the official pages
npx tsx src/cli.ts fetch --state tx
npx tsx src/cli.ts fetch --state tx --water 0433

# 1. Read the source sections, then parse as a dry run and read every warning
npm run source:sections -- --water 0433
npx tsx src/cli.ts parse --state tx
npx tsx src/cli.ts parse --state tx --water 0433

# 2. Compare against the last committed data
npx tsx src/cli.ts diff --base /path/to/previous/data

# 3. Edit YAML so each set is correct and publishes
#    status: published
#    verified:
#      at: YYYY-MM-DD
#      by: source-crosscheck
#    and confirm each variant's evidence quote and locator

# 4. Verify evidence against the raw snapshots
#    The gate covers published and draft sets, so drafts cannot skip evidence checks.
npm run verify:data

# 5. Record the review
#    docs/verification/<date>-<state>.md  (see docs/verification/README.md)

# 6. Add a changelog entry with status: published

# 7. Validate and build
npm run typecheck
npm test
npm run validate
npm run build          # published sets only; drafts are omitted
```

Then sync into the site and run the site checks:

```bash
cd ../creelwise
npm run sync:data:published
npm run verify
```

Keep `PUBLIC_INDEXABLE=false` until the site policy and brand gates pass, even when the data is published.

## Refresh will revert publication state

`npm run refresh` runs fetch, parse with `--write`, validate, and build. The parsers write **every** set as `status: "draft"` with `verified.by: "auto-extract"`:

- `src/parse/statewide.ts` — statewide sets
- `src/parse/waterbody.ts` — waterbody proposals

For a curated waterbody file that already exists, parse writes a proposal under `raw/<state>/parsed/waterbodies/` instead of overwriting the curated YAML. But `statewide.yml` **is** overwritten, so a refresh silently returns the published baseline to draft. The manual `refresh-tx` workflow commits that change.

Until a preservation guard exists:

- Do not run `npm run refresh` or dispatch `refresh-tx` while published sets exist.
- Prefer `fetch` + `parse` dry runs, review the warnings, and edit YAML by hand.
- If a refresh is unavoidable, capture current `status`/`verified` values first, restore them after parsing, and review `git diff` before committing.

## Rollback

Publication is a normal commit, so roll back with git:

```bash
git revert <publication-commit>
npm run validate && npm run build
cd ../creelwise && npm run sync:data:published && npm run verify
```

If only one set is wrong, set it back to `draft`, remove `verified`, add a `correction` changelog entry, and rebuild. Do not delete evidence from other sets.

## Correcting a published value

Corrections must land in the YAML **and** in the parser or fixture that produced it. Otherwise the next refresh reintroduces the old value. Add a changelog entry of type `correction`, and update the verification record or add a new one.

## Adding a waterbody

0. Check the latest coverage audit (`docs/verification/`) and its template clusters so you review an existing rule pattern instead of starting from a blank page.
1. Confirm the waterbody is in `data/states/<code>/waterbodies/index.yml`; add it from the official exceptions list if missing.
2. `npx tsx src/cli.ts fetch --state tx --water <official-id>`
3. `npx tsx src/cli.ts parse --state tx --water <official-id>` and review warnings.
4. Run with `--write`. If the curated file does not exist, parse creates it as draft; if it exists, the proposal goes to `raw/`.
5. Curate numeric fields, add evidence quotes and locators, and set `scope: waterbody` with the correct `waterbody_id`.
6. Publish with a verification record and changelog entry.

## CI

- `validate.yml` runs typecheck, tests, validate, and build on every push and pull request. It does not publish.
- `refresh.yml` is manual-dispatch only and commits data changes. Treat it as unsafe against a published baseline until the refresh guard lands.

## Changelog

One file per day: `data/changelog/YYYY-MM-DD.yml`.

```yaml
entries:
  - id: 2026-12-03-tx-published-baseline
    date: "2026-12-03"
    state: TX
    type: import          # import | correction | rule-change | structure
    summary: One sentence a reader can understand.
    status: published     # draft while the change is unverified
```
