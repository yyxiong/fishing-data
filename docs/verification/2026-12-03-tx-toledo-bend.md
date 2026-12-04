# TX verification record — 2026-12-03 — Toledo Bend

Scope: Toledo Bend (TPWD water ID 0734) waterbody rules for the 2026-09-01 to 2027-08-31 season. Statewide rules were verified separately in `2026-12-03-tx.md`.

## Sources checked

| Source | URL | Result |
| --- | --- | --- |
| TPWD Toledo Bend regulations | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0734 | Reached; page contains the sections quoted in `data/states/tx/waterbodies/toledo-bend.yml`. |

Snapshot recorded in `toledo-bend.yml`: fetched 2026-12-03T10:18:33.956Z, sha256 `09e6949aa170d9a1a75cbe4d275745c492c27e1e0d6a77c8700a4d29dbc39794`.

The automatic parser captured the sections as prose only, so every numeric value below was extracted and checked by hand against the snapshot text.

## Records (11)

| Species / section | Rule | Source notes |
| --- | --- | --- |
| Largemouth bass | 14 in minimum; 8 black bass combination; possession 10 | Matches |
| Smallmouth bass | 14 in minimum; 8 black bass combination; possession 10 | Matches |
| Spotted bass | No minimum; 8 black bass combination; possession 10 | Source groups Alabama, Guadalupe, and spotted ("if present") |
| Common carp | No minimum; no daily limit | Represented as `species_id: common-carp` |
| Channel catfish | No minimum; daily and possession 50 combination; at most 5 ≥30 in | Also covers blue catfish |
| Crappie | No minimum; daily 25 combination | Matches |
| Alligator gar | 1 daily at any size; mandatory 24-hour reporting; possible spawning closures | Matches |
| Sunfish | No minimum; no daily limit | Matches |
| Trout | No minimum; daily 5 combination | Rainbow/brown and hybrids |
| White bass | No minimum; daily 25 | Matches |
| Striped bass | No minimum; daily 5; at most 2 ≥30 in | Matches |

## Findings and limits

- All eleven records match the official page. No numeric corrections were required.
- The page also carries a fish-consumption advisory note. It is not a bag or length rule and is not modeled; anglers should be pointed to TPWD for advisories.
- Combined sections remain single sets with `combination_key`. Blue catfish now resolve to the channel catfish set and Alabama/Guadalupe bass to the spotted bass rule through `covers_species_ids`; both also have species pages.
- Hybrid striped bass appear in the section heading but the sentence gives limits for striped bass only. No local hybrid coverage is claimed; hybrid questions fall back to the statewide striped/hybrid rule rather than an inferred local rule.
- The "no bag limits on other species of gar" sentence is not modeled because only alligator gar has a catalog entry.
- Waterbodies with local rules increase from 1 to 2; index-only waterbodies fall from 103 to 102.
- Publication does not authorize public indexing. The site keeps `PUBLIC_INDEXABLE=false` until the policy/brand gates pass.

## Publication checklist

```sh
npm run validate      # OK: 39 sets, 0 errors
npm test              # 23 passed
npm run build         # 39 published, 0 drafts
```

Site-side sync and checks are recorded in the Creelwise commit that consumes this data.

## P0 correction — 2026-12-03

- Added the missing flathead catfish set: 18-inch minimum; daily and possession limit 10. Source sentence: “For flathead catfish, minimum length limit = 18 inches; daily bag and possession limit = 10.”
- Toledo Bend now has 12 published sets. Repository total after this correction is 82 published sets.
- `npm run validate` reports 82 sets, 0 errors, 0 warnings.

## Sign-off

Publication was performed under the owner's roadmap task F1 (content expansion for Toledo Bend). Method: agent-assisted source cross-check (`verified.by: source-crosscheck`). Remaining before indexing: policy/brand gate and an owner sign-off on the expanded baseline.
