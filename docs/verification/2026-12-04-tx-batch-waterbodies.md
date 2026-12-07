# TX verification record — 2026-12-04 batch waterbodies

Scope: 91 standalone Texas waterbodies not previously curated, effective 2026-09-01 through 2027-08-31. All 1,197 modeled sets were promoted into `data/states/tx/waterbodies/` as `status: draft` only, then published later the same day after the evidence gate and zone-aware keeper checks: see [`2026-12-04-tx-batch-waterbodies-publish.md`](./2026-12-04-tx-batch-waterbodies-publish.md). The draft-stage findings below are preserved as the review record.

## Sources checked

| Source | URL | Result |
| --- | --- | --- |
| TPWD waterbody regulations | `https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water={water_id}` | Reached for all 91 pages; each page's `<h1>` name, sections, and numeric tokens were compared with the modeled sets. |

Every promoted YAML carries its page URL, fetch time, and sha256 in its `snapshot` block. Snapshots live in gitignored `raw/` and are not committed.

## Method

1. `npx tsx src/parse/complete-cli.ts --all --write` produced proposals for all 94 index-only pages under `raw/tx/parsed/waterbodies/`.
2. `npx tsx raw/tx/review-proposals.ts` re-read each raw page and compared it section-by-section against the proposal:
   - every source rule section maps to at least one evidence locator;
   - every source note is preserved in `page_notes` or a variant note;
   - every gear restriction is attached to its sets;
   - every numeric token on the page appears in the modeled JSON;
   - no variant is empty;
   - every evidence quote appears verbatim in the current raw snapshot.
3. All 30 section templates from the coverage audit plus every multi-`<dd>` page were read manually.
4. Reviewed proposals were copied into `data/states/tx/waterbodies/` with `status: draft`, and `verified.by` changed from `auto-extract` to `source-crosscheck` to record the section-level cross-check. `verified.at` stays at the review date.
5. The Southeast Texas group page (`setx`) was excluded because it is a group page, not a waterbody. State Parks (`spk0`) and Sections of Rivers within State Parks (`spk1`) remain index-only because they carry no harvest rules.

Harness result across 92 proposals: missing numbers 0, unmodeled sections 0, unpreserved notes 0, unpreserved gear 0, empty fields 0, missing quotes 0. The harness also reports informational flag gaps (a flag the prose does not explicitly state, e.g. no `season` value on a Gar section); these are not coverage failures and were reviewed manually.

## Records (91 pages, 1,197 draft sets)

`sections` counts sibling `<dd>` source blocks; `sets` counts modeled draft regulation sets. A page can produce more sets than sections because a general all-species note expands into per-species coverage.

| Waterbody | ID | Official water id | Sections | Draft sets |
| --- | --- | --- | --- | --- |
| Abilene | `tx-abilene` | 0001 | 9 | 10 |
| Alan Henry | `tx-alan-henry` | 0006 | 10 | 11 |
| Athens | `tx-athens` | 0031 | 9 | 12 |
| B. A. Steinhagen | `tx-b-a-steinhagen` | 0694 | 10 | 12 |
| Bastrop | `tx-bastrop` | 0046 | 10 | 12 |
| Bellwood | `tx-bellwood` | 0064 | 10 | 12 |
| Belton (Bell County) | `tx-belton-bell-county` | 0061 | 10 | 12 |
| Bob Sandlin | `tx-bob-sandlin` | 0646 | 9 | 12 |
| Boerne City Park Lake | `tx-boerne-city-park-lake` | 0091 | 10 | 12 |
| Lower Bois d'Arc Creek Reservoir | `tx-lower-bois-d-arc-creek-reservoir` | 2067 | 9 | 12 |
| Victor Braunig | `tx-victor-braunig` | 0106 | 10 | 13 |
| Brushy Creek Lake and Brushy Creek | `tx-brushy-creek-lake-and-brushy-creek` | 1930 | 3 | 15 |
| Lake Bryan | `tx-lake-bryan` | 0886 | 10 | 12 |
| Buck Lake | `tx-buck-lake` | 0085 | 4 | 22 |
| Calaveras | `tx-calaveras` | 0131 | 10 | 13 |
| "Canyon Lake Project #6" | `tx-canyon-lake-project-6` | 0148 | 2 | 15 |
| Canyon | `tx-canyon` | 0143 | 11 | 12 |
| Casa Blanca | `tx-casa-blanca` | 0149 | 9 | 12 |
| Choke Canyon Reservoir | `tx-choke-canyon-reservoir` | 0164 | 9 | 12 |
| Clear Creek | `tx-clear-creek` | 1695 | 11 | 14 |
| Clear Fork Trinity River | `tx-clear-fork-trinity-river` | 1109 | 10 | 12 |
| Clear Lake | `tx-clear-lake` | 0173 | 10 | 12 |
| Cleburne State Park | `tx-cleburne-state-park` | 0176 | 11 | 12 |
| Coffee Mill | `tx-coffee-mill` | 0178 | 10 | 12 |
| Como (Fort Worth) | `tx-como-fort-worth` | 0188 | 3 | 15 |
| North Concho River | `tx-north-concho-river` | 1408 | 2 | 15 |
| South Concho River | `tx-south-concho-river` | 1550 | 2 | 15 |
| Davy Crockett | `tx-davy-crockett` | 0230 | 10 | 12 |
| Deputy Darren Goforth Park Lake | `tx-deputy-darren-goforth-park-lake` | 1424 | 2 | 15 |
| Devils River | `tx-devils-river` | 1147 | 10 | 13 |
| Elm | `tx-elm` | 0269 | 3 | 15 |
| Fayette County | `tx-fayette-county` | 0282 | 10 | 12 |
| Forest Park (Denton) | `tx-forest-park-denton` | 2006 | 3 | 22 |
| Fort Parker State Park | `tx-fort-parker-state-park` | 0291 | 11 | 12 |
| Generations Park | `tx-generations-park` | 0071 | 3 | 22 |
| Gilmer Reservoir | `tx-gilmer-reservoir` | 1778 | 9 | 12 |
| Grapevine | `tx-grapevine` | 0320 | 10 | 11 |
| Guadalupe River | `tx-guadalupe-river` | 1244 | 11 | 14 |
| Houston County | `tx-houston-county` | 0369 | 9 | 12 |
| Hubbard Creek Reservoir | `tx-hubbard-creek-reservoir` | 0372 | 9 | 12 |
| Jacksonville | `tx-jacksonville` | 0389 | 9 | 11 |
| Joe Pool | `tx-joe-pool` | 0582 | 9 | 12 |
| Kirby | `tx-kirby` | 0416 | 10 | 14 |
| Kurth | `tx-kurth` | 0420 | 9 | 12 |
| Lake Kyle | `tx-lake-kyle` | 1088 | 3 | 22 |
| Lady Bird Lake | `tx-lady-bird-lake` | 0737 | 9 | 12 |
| Lake O' the Pines | `tx-lake-o-the-pines` | 0428 | 9 | 12 |
| Lavon | `tx-lavon` | 0434 | 10 | 12 |
| Lewisville | `tx-lewisville` | 0301 | 10 | 12 |
| Lost Maples - Lower | `tx-lost-maples-lower` | 0963 | 4 | 18 |
| Lost Maples - Upper | `tx-lost-maples-upper` | 0962 | 4 | 18 |
| Madisonville | `tx-madisonville` | 0469 | 3 | 15 |
| Marine Creek (Ft. Worth) | `tx-marine-creek-ft-worth` | 0471 | 9 | 12 |
| Meredith | `tx-meredith` | 0494 | 11 | 14 |
| Mill Creek Lake | `tx-mill-creek-lake` | 0503 | 9 | 12 |
| Mineral Wells | `tx-mineral-wells` | 0507 | 11 | 12 |
| Monticello | `tx-monticello` | 0090 | 9 | 12 |
| Moss | `tx-moss` | 0511 | 9 | 12 |
| Mountain Creek Lake (Dallas County) | `tx-mountain-creek-lake-dallas-county` | 0513 | 10 | 12 |
| Murvaul | `tx-murvaul` | 0519 | 9 | 12 |
| Nacogdoches | `tx-nacogdoches` | 0521 | 9 | 12 |
| Naconiche | `tx-naconiche` | 2010 | 10 | 12 |
| Nasworthy | `tx-nasworthy` | 0522 | 9 | 12 |
| Neches River | `tx-neches-river` | 1402 | 10 | 12 |
| Nelson Park | `tx-nelson-park` | 0524 | 3 | 22 |
| O. H. Ivie | `tx-o-h-ivie` | 0688 | 9 | 11 |
| Palestine | `tx-palestine` | 0566 | 9 | 12 |
| Lake Pflugerville | `tx-lake-pflugerville` | 1973 | 10 | 12 |
| Pilant | `tx-pilant` | 0578 | 3 | 15 |
| Pinkston | `tx-pinkston` | 0658 | 10 | 12 |
| Proctor | `tx-proctor` | 0594 | 9 | 12 |
| Purtis Creek State Park Lake | `tx-purtis-creek-state-park-lake` | 0593 | 11 | 12 |
| Ratcliff | `tx-ratcliff` | 0598 | 11 | 12 |
| Raven | `tx-raven` | 0599 | 11 | 12 |
| Ray Hubbard | `tx-ray-hubbard` | 0600 | 9 | 12 |
| Red River | `tx-red-river` | 1489 | 12 | 14 |
| Richland-Chambers | `tx-richland-chambers` | 0615 | 10 | 12 |
| Sheldon | `tx-sheldon` | 0667 | 11 | 12 |
| Sulphur River | `tx-sulphur-river` | 1569 | 10 | 12 |
| Tankersley | `tx-tankersley` | 0713 | 10 | 12 |
| Tawakoni | `tx-tawakoni` | 0714 | 9 | 12 |
| Timpson | `tx-timpson` | 0731 | 9 | 12 |
| Trinity River | `tx-trinity-river` | 1592 | 13 | 16 |
| Tucker | `tx-tucker` | 0747 | 3 | 15 |
| Village Creek | `tx-village-creek` | 1615 | 10 | 12 |
| Waco | `tx-waco` | 0763 | 10 | 12 |
| Walter E. Long Reservoir | `tx-walter-e-long-reservoir` | 0235 | 9 | 12 |
| Welsh | `tx-welsh` | 0867 | 9 | 12 |
| West Fork Trinity River | `tx-west-fork-trinity-river` | 1632 | 10 | 12 |
| Wheeler Branch Reservoir | `tx-wheeler-branch-reservoir` | 0045 | 11 | 14 |
| Worth | `tx-worth` | 0803 | 11 | 12 |

## Multi-zone pages

Five pages stack multiple `<dd>` blocks under one heading. Each block is modeled as its own set with a `zone-N` suffix and the block label carried in `conditions.note`:

| Page | Zones modeled |
| --- | --- |
| Clear Creek | Largemouth bass boundary zone (14 in → 12 in) |
| Devils River | Special zone with catch-and-release-only black bass |
| Guadalupe River | Three trout zones: outside (no min, 5), 12–18 slot with artificial lures, 18 in min with one-fish bag and artificial lures |
| Red River | Alligator gar zones including the May closure |
| Trinity River | Channel catfish, flathead catfish, and gar zones |

## Findings and limits

- Zero harness gate failures across all 92 proposals. Numeric tokens, section mapping, notes, gear text, and evidence quotes all reconcile.
- Pages with 2–4 sections and 11–22 sets are general-note pages (e.g. a single all-species bag note plus exceptions); the expansion is intentional and was reviewed.
- Red River emits the parser warning: the May closure is modeled as a zoned rule, and the geographic scope plus the rule outside May should be re-read before publishing that set. Resolved in the [keeper spot-check record](./2026-12-04-tx-keeper-spotcheck.md): May is a date-window closure, outside May is 1/day any size, and the six-county scope includes Lake Texoma. The warning remains as a regeneration prompt.
- The statewide snapshot hash in `data/states/tx/statewide.yml` differed from the newest raw snapshot at promotion time. Resolved on 2026-12-04 by a stable re-fetch: all 16 statewide rules re-parsed identically and the snapshot hash was updated; `verify:data` is clean.
- At draft-promotion time, `npm run verify:evidence` only checked published sets. This gap is closed: the verifier now supports `--include-draft`, and `verify:data` runs it, covering all 3,872 quotes after publication.
- All promoted sets remain `draft`. Keeper behavior is unchanged: the build still ships 141 published sets, and these waterbodies keep failing closed for uncovered species until published.
- Keeper spot checks are in the [spot-check record](./2026-12-04-tx-keeper-spotcheck.md): 86 draft waterbodies are keeper-clean; five pages with same-window geographic sub-zones (Clear Creek, Devils River, Guadalupe River, Red River striped bass, Trinity River channel catfish) are held until the keeper can select a zone or fail closed.

## Publication checklist

1. `npm run typecheck` — pass.
2. `npm test` — 6 files, 30 tests pass, including new regressions for multi-`<dd>` zones, `minimum length is`, and largemouth-only sublimits.
3. `npm run validate` — OK, 1 state, 1,338 sets, 0 errors, 0 warnings.
4. `npm run build` — 3 files, 141 published, 1,197 drafts omitted.
5. `npm run verify:data` — validate OK; evidence OK for 141 published sets (260 quotes), 1 snapshot warning as noted above.

## Sign-off

- Requested by: project owner (batch promotion into `data/`, not publication).
- Verification method: `source-crosscheck` via the section-level proposal harness plus manual template review on 2026-12-04.
- Remaining before publication: per-waterbody keeper spot checks are complete (see the [spot-check record](./2026-12-04-tx-keeper-spotcheck.md)); five zone-dependent pages remain held, and explicit owner instruction is still required per waterbody.

## Amendment 2026-12-07

The Red River May closure is no longer modeled with generic zone suffixes. The parser treats a general rule plus one labeled May closure as a date split, and the published IDs are now `tx-red-river-gar-alligator` and `tx-red-river-gar-alligator-may-closure`. No rule, evidence, source, effective date, or keeper decision changed. See [`2026-12-07-tx-red-river-gar-set-ids.md`](./2026-12-07-tx-red-river-gar-set-ids.md).
