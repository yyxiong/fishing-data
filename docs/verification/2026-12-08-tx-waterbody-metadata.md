# TX waterbody metadata verification — 2026-12-08

Scope: add optional `region` and fill `county` on the Texas waterbody index and curated waterbody files. No regulation set, evidence quote, effective date, or keeper decision changed.

## Sources checked

Fetched 2026-12-08 from the official TPWD Lake Finder. Region pages assigned each lake to one of seven TPWD regions; individual lake pages supplied the Location line used for county text.

| Source | URL | Result |
| --- | --- | --- |
| Lake Finder index | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/` | Reached; lists the seven regions |
| Panhandle Plains | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/inpanhd.phtml` | Reached; 155 unique lake labels across all region pages |
| Prairies & Lakes | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/inplains.phtml` | Reached |
| Pineywoods | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/ineast.phtml` | Reached |
| Gulf Coast | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/ingulf.phtml` | Reached |
| South Texas Plains | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/inscent.phtml` | Reached |
| Hill Country | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/inhillco.phtml` | Reached |
| Big Bend Country | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/inwest.phtml` | Reached; no indexed waterbody matched |
| Waterbody detail pages | `https://tpwd.texas.gov/fishboat/fish/recreational/lakes/<slug>/` | 65 of 66 fetched; `mountain_creek` returned HTTP 403 and kept its existing county |

## Matching and coverage

Names and aliases were normalized (case, punctuation, and the words lake/reservoir/city/park/project) before exact matching against the Lake Finder labels. No fuzzy or geographic inference was used.

| Metric | Count |
| --- | ---: |
| Indexed waterbodies | 104 |
| Region assigned | 66 |
| County recorded | 38 |
| Region assigned but no county on the lake page | 28 |
| No region (community lakes, rivers, special pages, or not in Lake Finder) | 38 |

Region totals: Panhandle Plains 8, Prairies & Lakes 28, Pineywoods 21, South Texas Plains 5, Hill Country 3, Gulf Coast 1, Big Bend Country 0.

One existing county value was corrected from the Belton lake page: `Bell County` → `Bell and Coryell counties`. The Dallas County entry for Mountain Creek was retained because its detail page could not be fetched.

## Findings and limits

- Region is display/grouping metadata only. It does not affect keeper resolution or the statewide fallback.
- `county` stays a free-text field because many Texas reservoirs cross county lines; a single county code would lose official information.
- Waterbodies without a Lake Finder listing keep `region` empty. The site shows “Not listed” and does not infer a region from the name or nearby waters.
- `region` validation is limited to the TPWD Lake Finder taxonomy; an unknown region fails the schema instead of entering the dataset.
- County coverage remains partial. Filling the remaining 66 entries requires per-page review of community-lake and river sources that are outside the Lake Finder.

## Publication checklist

1. `npm run typecheck` — passed.
2. `npm run validate` — 0 errors, 0 warnings (1 state, 1,340 sets).
3. `npm test` — 54 passed (10 files), including new waterbody meta schema tests.
4. `npm run build` — 3 files, 1,340 published sets, 0 drafts omitted.
5. `npm run sync:data:published` in `creelwise` — 1,340 published records synced.
6. `npm run check` — 0 errors, 0 warnings, 0 hints.
7. `npm test` in `creelwise` — 79 passed.
8. `npm run build` in `creelwise` — 266 pages.
9. `npm run test:e2e` — waterbody page depth, related waters, and print region checks added.

## Sign-off

- Requested by: post-launch roadmap P0-WB.
- Verification method: official TPWD Lake Finder region pages plus detail-page Location lines; exact normalized name matching; schema validation.
- Remaining before broader use: county coverage for the 66 entries without a Lake Finder county, and a direct TPWD source for each filled county if county text becomes a ranking or filtering surface.
