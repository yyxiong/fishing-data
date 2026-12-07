# TX keeper spot check — 2026-12-04

Scope: every waterbody in the preview dataset — 91 newly promoted draft waterbodies plus the 10 already-published waterbodies as a regression check — against the keeper at `/Users/emily/workspace/sites/project-fishing/creelwise/src/lib/keeper.ts`. This is a keeper-behavior check, not a new source review and not a publication.

## Method

1. Built a draft-inclusive dataset: `npx tsx src/cli.ts build --include-draft --out /tmp/tx-preview`.
2. `npx tsx raw/tx/keeper-spotcheck.ts` loaded that dataset and, for every waterbody and every locally modeled species:
   - sampled the first, middle, and last day of each declared date window (plus every boundary length: `min-1`/`min`, `max`/`max+1`, `slot_min`, `slot_min+1`, slot midpoint, `slot_max-1`, `slot_max`);
   - computed an independent expected decision from the active variants (release on `daily: 0` or any size violation, otherwise keep);
   - compared it with `evaluateKeeper`;
   - asserted that draft-only waterbodies return `draft: true`, that in-season dates carry no effective-date warning, and that `must_retain` rules surface the keep note.
3. Checked statewide fallback with a species that has a statewide set but no local set for that waterbody.
4. Checked index-only fail-closed behavior for indexed waterbodies with no file.
5. Detected zone conflicts: on a date where several variants share the same date window, some allow a length while another forbids it. That means the waterbody has geographic sub-zones, and the current keeper has no zone/segment selector.

Boundary results: 5,658 checks, 0 failures. Statewide fallback: 83 checks, 0 failures. Index-only: 3 checks, 0 failures. The only findings are five geographic-zone waterbodies below.

## Per-waterbody results

`Species` is the number of locally modeled species; `Checks` is the number of keeper decisions compared; `⚠` marks geographic-zone conflicts, not boundary failures.

| Waterbody | ID | Status | Species | Checks | Failures | Zone conflicts |
| --- | --- | --- | --- | --- | --- | --- |
| Abilene | `tx-abilene` | draft | 10 | 45 | 0 | 0 |
| Alan Henry | `tx-alan-henry` | draft | 11 | 48 | 0 | 0 |
| Athens | `tx-athens` | draft | 12 | 63 | 0 | 0 |
| B. A. Steinhagen | `tx-b-a-steinhagen` | draft | 12 | 54 | 0 | 0 |
| Bastrop | `tx-bastrop` | draft | 12 | 63 | 0 | 0 |
| Bellwood | `tx-bellwood` | draft | 12 | 54 | 0 | 0 |
| Belton (Bell County) | `tx-belton-bell-county` | draft | 12 | 54 | 0 | 0 |
| Bob Sandlin | `tx-bob-sandlin` | draft | 12 | 54 | 0 | 0 |
| Boerne City Park Lake | `tx-boerne-city-park-lake` | draft | 12 | 54 | 0 | 0 |
| Lower Bois d'Arc Creek Reservoir | `tx-lower-bois-d-arc-creek-reservoir` | draft | 12 | 54 | 0 | 0 |
| Victor Braunig | `tx-victor-braunig` | draft | 13 | 63 | 0 | 0 |
| Brushy Creek Lake and Brushy Creek | `tx-brushy-creek-lake-and-brushy-creek` | draft | 15 | 54 | 0 | 0 |
| Lake Bryan | `tx-lake-bryan` | draft | 12 | 54 | 0 | 0 |
| Buck Lake | `tx-buck-lake` | draft | 22 | 66 | 0 | 0 |
| Calaveras | `tx-calaveras` | draft | 13 | 63 | 0 | 0 |
| Canyon | `tx-canyon` | draft | 12 | 54 | 0 | 0 |
| Canyon Lake Project #6 | `tx-canyon-lake-project-6` | draft | 15 | 54 | 0 | 0 |
| Casa Blanca | `tx-casa-blanca` | draft | 12 | 54 | 0 | 0 |
| Choke Canyon Reservoir | `tx-choke-canyon-reservoir` | draft | 12 | 57 | 0 | 0 |
| Clear Creek | `tx-clear-creek` | draft | 12 | 60 | 0 | 3 ⚠ |
| Clear Fork Trinity River | `tx-clear-fork-trinity-river` | draft | 12 | 54 | 0 | 0 |
| Clear Lake | `tx-clear-lake` | draft | 12 | 54 | 0 | 0 |
| Cleburne State Park | `tx-cleburne-state-park` | draft | 12 | 54 | 0 | 0 |
| Coffee Mill | `tx-coffee-mill` | draft | 12 | 54 | 0 | 0 |
| Como (Fort Worth) | `tx-como-fort-worth` | draft | 15 | 54 | 0 | 0 |
| North Concho River | `tx-north-concho-river` | draft | 15 | 54 | 0 | 0 |
| South Concho River | `tx-south-concho-river` | draft | 15 | 54 | 0 | 0 |
| Davy Crockett | `tx-davy-crockett` | draft | 12 | 54 | 0 | 0 |
| Deputy Darren Goforth Park Lake | `tx-deputy-darren-goforth-park-lake` | draft | 15 | 54 | 0 | 0 |
| Devils River | `tx-devils-river` | draft | 12 | 54 | 0 | 9 ⚠ |
| Elm | `tx-elm` | draft | 15 | 54 | 0 | 0 |
| Fayette County | `tx-fayette-county` | draft | 12 | 66 | 0 | 0 |
| Forest Park (Denton) | `tx-forest-park-denton` | draft | 22 | 66 | 0 | 0 |
| Fort Parker State Park | `tx-fort-parker-state-park` | draft | 12 | 54 | 0 | 0 |
| Generations Park | `tx-generations-park` | draft | 22 | 66 | 0 | 0 |
| Gilmer Reservoir | `tx-gilmer-reservoir` | draft | 12 | 54 | 0 | 0 |
| Grapevine | `tx-grapevine` | draft | 11 | 48 | 0 | 0 |
| Guadalupe River | `tx-guadalupe-river` | draft | 12 | 66 | 0 | 3 ⚠ |
| Houston County | `tx-houston-county` | draft | 12 | 63 | 0 | 0 |
| Hubbard Creek Reservoir | `tx-hubbard-creek-reservoir` | draft | 12 | 54 | 0 | 0 |
| Jacksonville | `tx-jacksonville` | draft | 11 | 48 | 0 | 0 |
| Joe Pool | `tx-joe-pool` | draft | 12 | 63 | 0 | 0 |
| Kirby | `tx-kirby` | draft | 14 | 60 | 0 | 0 |
| Kurth | `tx-kurth` | draft | 12 | 54 | 0 | 0 |
| Lake Kyle | `tx-lake-kyle` | draft | 22 | 66 | 0 | 0 |
| Lady Bird Lake | `tx-lady-bird-lake` | draft | 12 | 63 | 0 | 0 |
| Lake O' the Pines | `tx-lake-o-the-pines` | draft | 12 | 57 | 0 | 0 |
| Lavon | `tx-lavon` | draft | 12 | 54 | 0 | 0 |
| Lewisville | `tx-lewisville` | draft | 12 | 54 | 0 | 0 |
| Lost Maples - Lower | `tx-lost-maples-lower` | draft | 17 | 51 | 0 | 0 |
| Lost Maples - Upper | `tx-lost-maples-upper` | draft | 17 | 51 | 0 | 0 |
| Madisonville | `tx-madisonville` | draft | 15 | 54 | 0 | 0 |
| Marine Creek (Ft. Worth) | `tx-marine-creek-ft-worth` | draft | 12 | 54 | 0 | 0 |
| Meredith | `tx-meredith` | draft | 14 | 60 | 0 | 0 |
| Mill Creek Lake | `tx-mill-creek-lake` | draft | 12 | 54 | 0 | 0 |
| Mineral Wells | `tx-mineral-wells` | draft | 12 | 54 | 0 | 0 |
| Monticello | `tx-monticello` | draft | 12 | 63 | 0 | 0 |
| Moss | `tx-moss` | draft | 12 | 54 | 0 | 0 |
| Mountain Creek Lake (Dallas County) | `tx-mountain-creek-lake-dallas-county` | draft | 12 | 54 | 0 | 0 |
| Murvaul | `tx-murvaul` | draft | 12 | 63 | 0 | 0 |
| Nacogdoches | `tx-nacogdoches` | draft | 12 | 54 | 0 | 0 |
| Naconiche | `tx-naconiche` | draft | 12 | 54 | 0 | 0 |
| Nasworthy | `tx-nasworthy` | draft | 12 | 51 | 0 | 0 |
| Neches River | `tx-neches-river` | draft | 12 | 54 | 0 | 0 |
| Nelson Park | `tx-nelson-park` | draft | 22 | 66 | 0 | 0 |
| O. H. Ivie | `tx-o-h-ivie` | draft | 11 | 48 | 0 | 0 |
| Palestine | `tx-palestine` | draft | 12 | 54 | 0 | 0 |
| Lake Pflugerville | `tx-lake-pflugerville` | draft | 12 | 54 | 0 | 0 |
| Pilant | `tx-pilant` | draft | 15 | 54 | 0 | 0 |
| Pinkston | `tx-pinkston` | draft | 12 | 63 | 0 | 0 |
| Proctor | `tx-proctor` | draft | 12 | 57 | 0 | 0 |
| Purtis Creek State Park Lake | `tx-purtis-creek-state-park-lake` | draft | 12 | 54 | 0 | 0 |
| Ratcliff | `tx-ratcliff` | draft | 12 | 57 | 0 | 0 |
| Raven | `tx-raven` | draft | 12 | 57 | 0 | 0 |
| Ray Hubbard | `tx-ray-hubbard` | draft | 12 | 54 | 0 | 0 |
| Red River | `tx-red-river` | draft | 12 | 54 | 0 | 3 ⚠ |
| Richland-Chambers | `tx-richland-chambers` | draft | 12 | 54 | 0 | 0 |
| Sheldon | `tx-sheldon` | draft | 12 | 57 | 0 | 0 |
| Sulphur River | `tx-sulphur-river` | draft | 12 | 54 | 0 | 0 |
| Tankersley | `tx-tankersley` | draft | 12 | 54 | 0 | 0 |
| Tawakoni | `tx-tawakoni` | draft | 12 | 54 | 0 | 0 |
| Timpson | `tx-timpson` | draft | 12 | 63 | 0 | 0 |
| Trinity River | `tx-trinity-river` | draft | 13 | 63 | 0 | 3 ⚠ |
| Tucker | `tx-tucker` | draft | 15 | 54 | 0 | 0 |
| Village Creek | `tx-village-creek` | draft | 12 | 54 | 0 | 0 |
| Waco | `tx-waco` | draft | 12 | 54 | 0 | 0 |
| Walter E. Long Reservoir | `tx-walter-e-long-reservoir` | draft | 12 | 63 | 0 | 0 |
| Welsh | `tx-welsh` | draft | 12 | 54 | 0 | 0 |
| West Fork Trinity River | `tx-west-fork-trinity-river` | draft | 12 | 54 | 0 | 0 |
| Wheeler Branch Reservoir | `tx-wheeler-branch-reservoir` | draft | 14 | 69 | 0 | 0 |
| Worth | `tx-worth` | draft | 12 | 54 | 0 | 0 |
| Caddo | `tx-caddo` | published | 10 | 45 | 0 | 0 |
| Community Fishing Lakes | `tx-community-fishing-lakes` | published | 14 | 51 | 0 | 0 |
| Conroe | `tx-conroe` | published | 13 | 60 | 0 | 0 |
| Falcon | `tx-falcon` | published | 12 | 54 | 0 | 0 |
| Lake Fork | `tx-lake-fork` | published | 12 | 66 | 0 | 0 |
| Livingston | `tx-livingston` | published | 11 | 51 | 0 | 0 |
| Sabine River | `tx-sabine-river` | published | 12 | 48 | 0 | 0 |
| Sam Rayburn | `tx-sam-rayburn` | published | 12 | 54 | 0 | 0 |
| Texoma | `tx-texoma` | published | 16 | 60 | 0 | 0 |
| Toledo Bend | `tx-toledo-bend` | published | 12 | 45 | 0 | 0 |

## Red River May closure — resolved

Source page 1489 has two Gar blocks: a general alligator gar rule and a labeled "Below Lake Texoma" block. The second block's prose reads "During May, no person shall take alligator gar from, or possess alligator gar while on, the Red River (including Lake Texoma) and all tributaries that drain directly or indirectly to the Red River on the Texas/Oklahoma border in Cooke, Grayson, Fannin, Lamar, Red River, and Bowie counties."

Resolution:

- The closure is modeled as a date-window restriction on the Red River waterbody itself (`05-01..05-last`, `daily: 0`), matching the existing published Texoma May-closure pattern. No separate geographic selector is required: the page is the Red River, and the prose scope is that river plus its listed border-county tributaries.
- Outside May, the general rule applies: 1 alligator gar per day, any size.
- The label "Below Lake Texoma" is preserved in `conditions.note`; the full six-county scope stays in the variant notes and the verbatim evidence quote.
- Regression test added: `models a labeled May alligator gar closure beside the year-round rule` in `tests/parse-waterbody.test.ts`.

Keeper matrix:

| Case | Decision | Matches source |
| --- | --- | --- |
| Alligator gar 12 in, 2027-05-15 | Release — harvest closed | Yes |
| Alligator gar 12 in, 2026-10-15 | Keep — no size limit | Yes (1/day any size) |

The parser still emits the review prompt "May closure modeled as a zoned rule; verify the geographic scope and the rule outside May" on every regeneration. It is a deliberate prompt, not an open question; both points are answered above.

## Geographic-zone conflicts (hold before publishing)

These five pages contain sub-zone or sub-segment rules that share the same date window. The keeper has no zone selector, so it currently unions the variants and becomes overly restrictive for part of the waterbody:

| Waterbody | Conflicting rule | Keeper effect | Needed for publication |
| --- | --- | --- | --- |
| Clear Creek | Largemouth bass: general 14 in vs 12 in on the Galveston–Harris County boundary section | 12–13 in always release, including the 12 in zone | Zone/segment selector or a "check which section" unknown result |
| Devils River | Largemouth/smallmouth: 14 in outside the special zone vs catch-and-release-only inside it | Every black bass release, including legal 14 in+ outside the special zone | Zone selector |
| Guadalupe River | Trout: no minimum outside special zones; 12–18 in slot in Zone 1; 18 in minimum/1 fish in Zone 2 | Every trout under 18 in release and 12–18 in slot release, regardless of zone | Zone selector |
| Red River | Striped bass: 18 in general vs no minimum below Lake Texoma including Shawnee Creek | 12–17 in always release, including the below-Texoma reach where they are legal | Zone selector (the May gar closure is unaffected) |
| Trinity River | Channel catfish: no minimum/25 on the main stem except Polk and San Jacinto counties vs 12 in/10 from the Lake Livingston dam to FM 3278 | 11 in always release, including the main-stem reach with no minimum | Segment selector |

These are data-complete but not keeper-safe. Recommendation: publish the other 86 draft waterbodies when approved; keep these five `draft` until the keeper can ask for a zone or return `unknown` for same-window conflicting variants.

## Statewide snapshot hash — resolved

- Re-fetched the TPWD statewide page three times; the hash is stable at `7a356fe902262c25bdf313e5ac54115b40dfbced6c24134c7a466be9b24072cc` (67,509 bytes), fetched at `2026-12-04T02:14:40.348Z`.
- Re-parsed the page and compared all 16 statewide sets field by field with the published YAML: identical values (the only differences were JSON key order inside two bag objects).
- Updated `data/states/tx/statewide.yml` `snapshot.fetched_at`/`sha256` to the stable fetch.
- `npm run verify:data` now reports no snapshot warning and all 260 published evidence quotes found.

## Limits

- The keeper checks one fish at a time. Numeric daily/possession bags, combination limits, gear/bait, and angler-type conditions are surfaced but not evaluated; this check does not change that.
- Draft-inclusive results come from the preview build; the default published build still ships 141 sets, so none of these decisions are live yet.
- The seven-day effective window and date-window sampling cover the declared 2026-09-01 to 2027-08-31 season only.

## Commands

```sh
npx tsx src/cli.ts build --include-draft --out /tmp/tx-preview
npx tsx raw/tx/keeper-spotcheck.ts
npm run typecheck
npx vitest run tests/parse-waterbody.test.ts
npm run verify:data
```

## Amendment 2026-12-07

The Red River alligator gar IDs were renamed from `tx-red-river-gar-alligator-zone-1` / `-zone-2` to `tx-red-river-gar-alligator` / `-may-closure`. The parser now recognizes the general-rule-plus-May-closure pattern as a date split rather than geographic zones, so regeneration keeps the clearer IDs. No values, evidence, sources, effective dates, or keeper decisions changed. See [`2026-12-07-tx-red-river-gar-set-ids.md`](./2026-12-07-tx-red-river-gar-set-ids.md).
