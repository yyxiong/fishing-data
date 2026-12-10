# TX verification record — Sabine River zone split — 2026-12-10

Scope: Sabine River (`tx-sabine-river`, TPWD water 1512), 20 published sets, effective 2026-09-01 to 2027-08-31. This record corrects a zone collapse: the page states separate upstream and Toledo Bend downstream rules, but the model applied the upstream rules to the whole river.

## Sources checked

| Source | URL | Result |
| --- | --- | --- |
| TPWD waterbody page | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=1512 | Reached; snapshot fetched 2026-12-03T15:03:08.855Z, sha256 `6be00da3f27cc2b6c98d7c82d949902336c5506d4d1c7658ddd5b103334be625` |
| TPWD statewide limits | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php | Used only for inherited statewide values: smallmouth minimum 14 in, spotted/Guadalupe/Alabama minimum none, white bass minimum 10 in, striped bass minimum 18 in |

## Zone rules compared

| Species | Upstream of Toledo Bend/LA state line | Toledo Bend Dam downstream | Result |
| --- | --- | --- | --- |
| Largemouth bass | 5 black bass, min 14 | 8 black bass, possession 10, min 12 | Both modeled with `zone` selectors |
| Smallmouth bass | 5 black bass, min 14 | 8 black bass, possession 10; minimum 14 inherited from statewide | `zone: downstream` set cites the local bag and the separate statewide minimum quote |
| Spotted / Guadalupe / Alabama bass | 5 black bass, no minimum | 8 black bass, possession 10; no minimum inherited from statewide | `covers_species_ids` retained in both zones |
| Channel / blue catfish | 25 combined, only 10 at 20 in or greater | 50 daily and possession, only 5 at 30 in or greater | Distinct sets per zone |
| Flathead catfish | 5, min 18 | 10 daily and possession, min 18 | Distinct sets per zone |
| Crappie | 25, min 10 | 25, no minimum | Distinct sets per zone |
| White bass | Statewide 25, min 10; no local upstream exception | 25, no minimum | Upstream set uses the statewide source; downstream set uses the waterbody source |
| Striped / hybrid striped bass | Statewide 5, min 18; no local upstream exception | 5, no minimum, only 2 at 30 in or greater | Upstream set uses the statewide source; downstream set uses the waterbody source |
| Carp, gar, sunfish, trout | Same rule on the page for both reaches | Same rule | Left unzoned so the keeper includes them under either zone |

## Findings and limits

- The previous YAML had 12 sets and no `zone` fields. It applied upstream black bass (5, min 14), catfish (25), flathead (5), and crappie (min 10) to the entire river, and exposed downstream-only white bass and striped bass rules upstream.
- The page names "Toledo Bend Dam to Sabine Pass" for black bass and "Toledo Bend Dam to I.H. 10 bridge" for catfish, crappie, white bass, and striped bass. The model uses one `downstream` zone key with a combined label; each set keeps the source's exact conditions note and locator.
- The downstream reach does not state a smallmouth minimum, so the statewide 14-inch minimum is inherited from the separate statewide source rather than guessed. Spotted/Guadalupe/Alabama inherit the statewide no-minimum rule.
- No possession number is invented for the upstream zone. The statewide two-times-daily rule produces possession 10 for black bass and flathead and 50 for channel catfish and crappie.
- Alligator gar, carp, sunfish, and trout rules are river-wide on the page and remain unzoned.

## Publication checklist

| Command | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run validate` | 3 states, 1,453 sets, 0 errors, 0 warnings |
| `npm test` | Pass |
| `npm run verify:data` | 124 files, 1,453 published + 0 draft, 4,409 evidence quotes, 3,065 numeric claims consistent; `verify:mi` 10 lakes pass |
| `npm run build` | 3 state files; 1,453 published sets |

## Spot checks

| Case | Expected |
| --- | --- |
| Sabine River, largemouth bass, 13 in, upstream zone | keep under the 14 in upstream minimum |
| Sabine River, largemouth bass, 13 in, downstream zone | keep under the 12 in downstream minimum |
| Sabine River, largemouth bass, 9th fish, downstream zone | release at the 8-fish daily bag |
| Sabine River, crappie, 9 in, upstream zone | release under the 10 in minimum |
| Sabine River, crappie, 9 in, downstream zone | keep; no minimum in the downstream reach |
| Sabine River, striped bass, 17 in, upstream zone | release under the statewide 18 in minimum |
| Sabine River, striped bass, 17 in, downstream zone | keep; no minimum in the downstream reach |
