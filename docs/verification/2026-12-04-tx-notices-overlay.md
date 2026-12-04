# TX notices overlay verification record — 2026-12-04

Scope: statewide TX notice overlay (`data/states/tx/notices.yml`) for dated temporary closures, emergency orders, and restrictions; keeper matching and fail-closed behavior; waterbody page rendering. No regulation sets changed. The production overlay ships empty because no active freshwater notice was posted on the review date.

## Sources checked

| Source | URL | Result |
| --- | --- | --- |
| TPWD Executive Orders index | https://tpwd.texas.gov/publications/executive_orders/ | Reached. EO 26-004 restricts fishing at Nature Center WMA; that property is not an indexed freshwater waterbody in this dataset, so no notice was published. |
| TPWD Alligator Gar Special Restrictions and Reporting | https://tpwd.texas.gov/oa/GarClosure | Reached. No temporary alligator gar closure or emergency order was listed for the current period. |

## Records (0)

| Species / section | Rule | Source notes |
| --- | --- | --- |
| — | No active notice published | Both official pages were reached on 2026-12-04; nothing matched an indexed waterbody and species. |

## Findings and limits

- The overlay is a matching layer, not a substitute for reviewing the official order. A notice is published only when it names a waterbody in `data/states/tx/waterbodies/index.yml` (or is statewide) and carries a verbatim source quote.
- EO 26-004 (Nature Center WMA) was not imported: the WMA is not a modeled waterbody, so the keeper cannot select it. Adding it would require a waterbody entry before a notice would be reachable.
- Alligator gar closures are seasonal and may be posted on the `oa/GarClosure` page. The page listed none for the current period; the source is registered as `tx-tpwd-gar-closure` for future notices.
- Notice windows are inclusive and may be open-ended. A missing `species_ids` covers every species; a missing `effective.to` stays active after the start date.
- The keeper checks notices after species, waterbody, and zone resolution but before seasonal-window and size/bag evaluation. A matching notice always returns “check the source.”
- Draft notices are omitted from the published build and shown with the draft label in preview builds.

## Publication checklist

1. `npm run validate` — OK: 1 state, 1,338 sets, 0 errors, 0 warnings (notices file included).
2. `npm test` — 40 tests passed, including 5 notice schema tests and a build test that omits draft notices.
3. `npm run typecheck` — clean.
4. `npm run build` — 3 files, 1,338 published sets, 0 drafts omitted; state JSON includes `notices: []`.
5. `npm run verify:data` — 102 files, 1,338 published + 0 draft sets, 3,872 evidence quotes matched in current snapshots.
6. `npm run sync:data:published` in `creelwise` — 1,338 published records synced; no drafts.
7. `creelwise`: `npm run check` clean, 50 unit tests passed, 164 pages built, 80 Playwright tests passed.

## Keeper spot checks

| Case | Result |
| --- | --- |
| Statewide notice, matching species and date | `unknown`, `blockedByNotice: true`, notice list populated |
| Same notice, date after `effective.to` | Standing rule evaluated; not blocked |
| Open-ended notice after `effective.from` | Blocked |
| Waterbody notice without that waterbody selected | Not blocked |
| Waterbody notice with the matching waterbody selected | Blocked |
| Species-filtered notice for another species | Not blocked |
| Notice without `species_ids` | Blocks the selected species |
| Zone-scoped notice with the matching zone selected | Blocked |
| Zone-scoped notice with another zone selected | Not blocked |
| Zone-scoped notice with no zone selected on a single-zone water | Blocked |
| Draft notice in preview | Blocked and marked draft |
| Production dataset | No notice matches; existing 5,704 keeper checks unchanged |

## Sign-off

- Publication requested by: owner instruction to build the Phase 2 notices overlay.
- Verification method: source-page review on 2026-12-04, schema and keeper unit fixtures, build and evidence verification, published-data sync.
- Recommended before public indexing: re-check the executive orders index and alligator gar page at each data refresh; add a notice only with a verbatim quote and a date-range match, and keep unrelated WMA or saltwater orders out of the overlay until their waterbodies are modeled.
