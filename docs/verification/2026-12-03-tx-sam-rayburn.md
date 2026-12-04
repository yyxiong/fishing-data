# TX verification record — 2026-12-03 — Sam Rayburn

Scope: Sam Rayburn (TPWD water ID 0640) waterbody rules for the 2026-09-01 to 2027-08-31 season. Statewide rules were verified separately in `2026-12-03-tx.md`.

## Sources checked

| Source | URL | Result |
| --- | --- | --- |
| TPWD Sam Rayburn regulations | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=0640 | Reached; page contains the sections quoted in `data/states/tx/waterbodies/sam-rayburn.yml`. |

Snapshot recorded in `sam-rayburn.yml`: fetched 2026-12-03T10:21:30.130Z, sha256 `c16540fbf8dac8e72e0a7aa766fc2c34b3b3d1c472758c06612ecd692489b18d`.

The automatic parser captured the sections as prose only, so every numeric value below was extracted and checked by hand against the snapshot text.

## Records (12)

| Species / section | Rule | Source notes |
| --- | --- | --- |
| Largemouth bass | 14 in minimum; 5 black bass combination | Matches |
| Smallmouth bass | 14 in minimum; 5 black bass combination | Matches |
| Spotted bass | No minimum; 5 black bass combination | Source groups Alabama, Guadalupe, and spotted |
| Common carp | No minimum; no daily limit | Represented as `species_id: common-carp` |
| Channel catfish | No minimum; daily and possession 50 combination; at most 5 ≥30 in | Also covers blue catfish |
| Crappie | 10 in minimum; daily 25 combination | Matches |
| Alligator gar | 1 daily at any size; mandatory 24-hour reporting; possible spawning closures | Matches |
| Sunfish | No minimum; no daily limit | Matches |
| Trout | No minimum; daily 5 combination | Rainbow/brown and hybrids |
| White bass | 10 in minimum; daily 25 | Matches |
| Striped bass | 18 in minimum; daily 5 combination | Matches |
| Hybrid striped bass | 18 in minimum; daily 5 combination | Added as its own species entry |

## Findings and limits

- All twelve records match the official page. No numeric corrections were required.
- The page also carries a fish-consumption advisory note. It is not a bag or length rule and is not modeled.
- Hybrid striped bass has a catalog entry (`hybrid-striped-bass`) but no statewide set; this is the first waterbody rule that targets it directly. The striped bass set and the hybrid set share `combination_key: striped_bass` to reflect "5 in any combination".
- Combined sections remain single sets with `combination_key`. Blue catfish share the channel catfish set, and Alabama/Guadalupe bass share the spotted bass rule.
- The "no bag limits on other species of gar" sentence is not modeled because only alligator gar has a catalog entry.
- Waterbodies with local rules increase from 2 to 3; index-only waterbodies fall from 102 to 101.
- Publication does not authorize public indexing.

## Publication checklist

```sh
npm run validate      # OK: 51 sets, 0 errors
npm test              # 23 passed
npm run build         # 51 published, 0 drafts
```

## Sign-off

Publication was performed under the owner's roadmap task F2 (content expansion for Sam Rayburn). Method: agent-assisted source cross-check (`verified.by: source-crosscheck`). Remaining before indexing: policy/brand gate and an owner sign-off on the expanded baseline.
