# TX batch waterbody publish — 2026-12-04

Scope: promote the 91 standalone Texas waterbodies imported on 2026-12-04 from `draft` to `published`, and close the five geographic-zone keeper gaps identified in the keeper spot check. Effective season: 2026-09-01 through 2027-08-31.

This is a publication record for the TPWD waterbody pages snapshotted on 2026-12-04. It is not legal advice and does not replace the official page.

## What changed

- 1,197 draft sets in 91 waterbody files were promoted to `status: published`.
- Repository totals are now **1,338 published sets**: 16 statewide sets plus 1,322 local sets across 101 waterbody files.
- 19 sets on five rivers received explicit `zone: { key, label }` metadata.
- The keeper now requires a zone when a species has more than one modeled geographic zone, and filters candidates to the selected zone. Without a selection it returns “check the source,” not a merged answer.
- The keeper’s no-answer paths now expose the official TPWD waterbody URL.
- The evidence verifier now checks draft and published sets. `verify:data` runs it with `--include-draft`, so future draft imports are gated before publication.

## Evidence and schema checks

```sh
npm run validate
# OK: no issues — 1 state, 1,338 sets, 0 errors, 0 warnings

npm run verify:data
# Evidence verifier: 102 files, 1,338 published + 0 draft sets,
# 3,872 evidence quotes found in the current raw snapshots.
```

Every promoted set kept its `verified.at: 2026-12-04` and `verified.by: source-crosscheck` metadata from the section-level review. All quotes were rechecked against the raw snapshots after promotion.

## Geographic zones

The five held pages were modeled as selectable zones instead of publishing a union of conflicting rules.

| Waterbody | Species with zones | Zone keys |
| --- | --- | --- |
| Clear Creek | Largemouth bass, spotted bass | `outside-county-line`, `county-line-section` |
| Devils River | Largemouth, smallmouth, spotted bass | `outside-special-zone`, `special-zone` |
| Guadalupe River | Trout | `outside-trout-zones`, `trout-zone-1`, `trout-zone-2` |
| Red River | Striped bass | `above-texoma`, `below-texoma` |
| Trinity River | Channel catfish, flathead catfish, alligator gar | `main-stem`, `livingston-dam-reach`; `outside-dallas-chambers-reach`, `dallas-chambers-reach` |

Notes:

- Zone labels for labeled source sections come from the page. The complementary “outside” labels for Clear Creek and Trinity alligator gar are editorial descriptions of the remaining water, not verbatim agency headings.
- Red River alligator gar remains unzoned. The May closure prose covers the Red River including Lake Texoma, so requiring a zone for that species would be misleading.
- The keeper still does not evaluate gear, bait, numeric daily-bag accounting, or temporary closures; those are surfaced as context only.

## Keeper regression

A published-data sweep re-ran the keeper over every locally modeled species:

- 5,704 date/boundary checks across 101 waterbodies.
- 0 decision failures.
- 5 zone pages rejected a missing zone (`zoneRequired: true`).
- Zone-selected checks matched independently computed expected decisions for each zone.
- No effective-date warnings inside the listed season.

## Build

```sh
npm run build
# built 3 files (1,338 published, 0 drafts omitted)
```

The three index-only group/special pages remain outside the waterbody files and still fail closed: Southeast Texas, State Parks, and Sections of Rivers within State Parks.

## Site sync and browser checks

```sh
cd ../creelwise
npm run sync:data:published   # 1,338 total, 1,338 published
npm run check                 # 0 errors, 0 warnings, 0 hints
npm test                      # 40 passed
npm run build                 # 164 pages
npm run test:e2e              # 78 passed
```

Browser spot checks on the built site:

- Clear Creek largemouth 13 in with no zone → “Check the source” with the zone selector visible.
- Clear Creek largemouth 13 in with `county-line-section` → Keep (12 in minimum at that reach).
- Clear Creek largemouth 13 in with `outside-county-line` → Release (14 in minimum outside the section).
- The keeper shows a direct official TPWD waterbody link for these results.
- The Clear Creek waterbody page has no horizontal overflow at 375 px; long zone labels wrap inside the rule cards.

## Limits

- Many promoted sets restate statewide limits. They are the rules listed on the official waterbody page, not necessarily a local exception. The site labels them as published local rules.
- The batch is tied to the 2026-12-04 snapshots. Re-fetch and re-review before the next TPWD rule cycle.
- Publication here is data publication, not a legal determination. `PUBLIC_INDEXABLE` and site policy gates remain separate.
