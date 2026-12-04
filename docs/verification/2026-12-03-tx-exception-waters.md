# TX exception-water verification record — 2026-12-03

Scope: Five high-risk exception entries for the 2026-09-01 to 2027-08-31 season: Caddo (0128), Livingston (0451), Sabine River (1512), Community Fishing Lakes (cfl0), and Falcon (0278).

## Sources checked

All pages were fetched live on 2026-12-03 and stored snapshots are referenced in each waterbody YAML.

| Waterbody | URL | Snapshot sha256 (prefix) |
| --- | --- | --- |
| Caddo | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0128 | `6d8264554621` |
| Livingston | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0451 | `b16a918ef185` |
| Sabine River | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=1512 | `6be00da3f27c` |
| Community Fishing Lakes | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=cfl0 | `83a4e44b3d02` |
| Falcon | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0278 | `39f855c60da8` |

## Caddo (10 sets)

| Section | Rule captured | Notes |
| --- | --- | --- |
| Black bass, largemouth | 14–18 in protected slot; 8 black bass daily; 10 possession; no more than 4 largemouth ≥18 in | Slot boundaries retainable |
| Black bass, spotted | No minimum; 8 black bass daily; 10 possession | Source names spotted only; Guadalupe/Alabama not covered by this section |
| Carp | No minimum; no daily limit | Common carp |
| Catfish | No minimum; 50 daily and possession; no more than 5 ≥30 in | Channel set covers blue catfish |
| Crappie | No minimum; 25 daily | Matches |
| Alligator gar | 1 daily; any size; 24-hour reporting; possible spawning closures | Matches |
| Sunfish | No minimum; no limit | Matches |
| Trout | No minimum; 5 daily | Matches |
| White bass | No minimum; 25 daily | Matches |
| Striped bass | 18 in minimum; 5 daily | Covers hybrid striped bass |

## Livingston (11 sets)

| Section | Rule captured | Notes |
| --- | --- | --- |
| Black bass, largemouth/smallmouth | 14 in minimum; 5 black bass daily | Matches |
| Black bass, spotted | No minimum; 5 black bass daily | Covers Guadalupe and Alabama bass |
| Carp | No minimum; no daily limit | Matches |
| Catfish | No minimum; 50 daily and possession; no more than 5 ≥30 in | Channel set covers blue catfish |
| Crappie | 10 in minimum; 25 daily | Matches |
| Alligator gar | Less than 48 in; 1 daily; 24-hour reporting; nighttime bow authorization note | Modeled with `max: 48` + `max_exclusive: true`, so exactly 48 in is released |
| Sunfish | No minimum; no limit | Matches |
| Trout | No minimum; 5 daily | Matches |
| White bass | 10 in minimum; 25 daily | Matches |
| Striped bass | 18 in minimum; 5 daily | Covers hybrid striped bass |

## Sabine River (12 sets)

| Section | Rule captured | Notes |
| --- | --- | --- |
| Black bass, largemouth/smallmouth | 14 in minimum; 5 black bass daily | Matches |
| Black bass, spotted | No minimum; 5 black bass daily | Covers Guadalupe and Alabama bass |
| Carp | No minimum; no daily limit | Matches |
| Catfish, channel/blue | No minimum; 25 daily; no more than 10 ≥20 in | Channel set covers blue catfish |
| Catfish, flathead | 18 in minimum; 5 daily | Matches |
| Crappie | 10 in minimum; 25 daily | Matches |
| Alligator gar | 1 daily; any size; 24-hour reporting; possible spawning closures | Matches |
| Sunfish | No minimum; no limit | Matches |
| Trout | No minimum; 5 daily | Matches |
| White bass | No minimum; 25 daily | Matches |
| Striped bass | No minimum; 5 daily; only 2 ≥30 in | Source body names striped bass only, so hybrid is not covered here |

## Community Fishing Lakes (14 sets)

| Section | Rule captured | Notes |
| --- | --- | --- |
| Note | 5 fish all species combined; only 1 black bass; no minimum except black bass at 14 in | Applied to black bass, catfish, crappie, trout, temperate bass, sunfish, common carp, walleye, saugeye, gar, shad, and paddlefish sets |
| Gear restrictions | Pole and line only; no more than two poles per angler | Stored in `conditions.gear` and shown on rule pages and keeper details |

The combined bag is represented with `combination_key: cfl_all_species` and a note. The keeper evaluates one fish at a time and tells the user to count all kept fish; it does not sum mixed catches.

## Falcon (12 sets)

| Section | Rule captured | Notes |
| --- | --- | --- |
| Black bass, largemouth/smallmouth | 14 in minimum; 5 black bass daily | Matches |
| Black bass, spotted | No minimum; 5 black bass daily | Covers Guadalupe and Alabama bass |
| Carp | No minimum; no daily limit | Matches |
| Catfish, channel/blue | No minimum; 25 daily; no more than 10 ≥20 in | Channel set covers blue catfish |
| Catfish, flathead | 18 in minimum; 5 daily | Matches |
| Crappie | 10 in minimum; 25 daily | Matches |
| Alligator gar | 5 daily; 10 possession; reporting not required | Matches |
| Sunfish | No minimum; no limit | Matches |
| Trout | No minimum; 5 daily | Matches |
| White bass | 10 in minimum; 25 daily | Matches |
| Striped bass | 18 in minimum; 5 daily | Covers hybrid striped bass |

## Findings and limits

- All 59 new sets were compared section by section against the five official pages. No numeric corrections were required.
- `max_exclusive` was added to the size schema for Livingston's "less than 48 inches" rule. Exactly 48 in now releases; a fish at a normal inclusive maximum remains retainable.
- `conditions.gear` is now surfaced on rule cards, regulation tables, and keeper details. It is still informational, not a decision condition.
- Combination limits are displayed with an explicit keeper note that mixed catches are not summed.
- Caddo's black bass section states a group bag limit but only gives length rules for largemouth and spotted bass. Smallmouth, Guadalupe, and Alabama bass at Caddo fall back to the statewide rule for both size and bag; confirm the local group bag on the official page. The same fallback applies to species a waterbody page does not mention.
- 94 indexed waterbodies remain uncurated and fail closed in the keeper.
- Publication does not authorize public indexing. `PUBLIC_INDEXABLE=false` remains until the policy/brand gates pass.

## Publication checklist

1. `npm run typecheck` — clean.
2. `npm run validate` — 141 sets, 0 errors, 0 warnings.
3. `npm test` — 23 tests pass.
4. `npm run build` — 141 published, 0 drafts.
5. `npm run sync:data:published` — 141 records synced.
6. `npm run check` — 0 errors.
7. `npm test` (site) — 18 tests pass.
8. `npm run build` (site) — 49 pages.
9. `npm run test:e2e` — 69 Playwright tests pass.

## Keeper spot checks against published data

| Case | Result |
| --- | --- |
| Livingston alligator gar 47.5 in | Keep — under 48 in |
| Livingston alligator gar 48 in | Release — not under 48 in maximum |
| Community Fishing Lakes largemouth 13 in | Release — under 14 in minimum |
| Community Fishing Lakes largemouth 14 in | Keep — gear and combination notes shown |
| Caddo largemouth 16 in | Release — inside 14–18 in protected slot |
| Caddo largemouth 18 in | Keep — 8 daily, 10 possession |
| Falcon alligator gar 40 in | Keep — 5 daily, 10 possession |

## Sign-off

- Publication requested by: project owner (2026-12-03).
- Verification method: field-by-field comparison against the five TPWD waterbody pages, plus automated validation and browser spot checks.
- Recommended before public indexing: re-check the Community Fishing Lakes combined-bag note and the Caddo black bass group bag against the live pages.

## Amendment — 2026-12-04 evidence verification

Added an automated evidence/snapshot verifier while documenting the fetch-and-verify method. Its first run found provenance problems in published records:

- Sabine River alligator gar used the Livingston "less than 48 inches" bag quote and an unsupported nighttime bow note. Corrected to the Sabine River bag quote and spawning-closure note.
- Falcon alligator gar cited a nighttime bow note that is not on the Falcon page. Removed and cited the Falcon spawning-closure sentence.
- Statewide alligator gar used one semicolon-joined notes quote that is not contiguous in the source. Split into three contiguous evidence entries.

The corrected sets were re-reviewed on 2026-12-04 and now use `verified.at: 2026-12-04`. The statewide snapshot was refreshed to the current raw page (`fetched_at 2026-12-03T15:03:15.761Z`, sha256 `2ef35741f574…`) after the evidence check passed.

Verification command:

```sh
npm run verify:data
```

Result: 11 data files, 141 published sets, 260 evidence quotes found in the current raw snapshots; zero failures.
