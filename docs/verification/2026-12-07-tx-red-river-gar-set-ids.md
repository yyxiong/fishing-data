# TX Red River alligator gar set-ID correction — 2026-12-07

Scope: naming-only correction for the two published Red River alligator gar sets. No regulation value, evidence quote, source, effective date, or keeper decision changed.

## Sources checked

| Source | URL | Result |
| --- | --- | --- |
| TPWD Red River waterbody page | https://tpwd.texas.gov/fishboat/fish/action/fishregs2.php?water=1489 | Existing snapshot unchanged; sha256 `a4c5e0c4bb5fc0f8d9cf91c1feae5b5ce7031c814c81b8e483916a51b321f506` |

## ID changes

| Rule | Before | After |
| --- | --- | --- |
| Year-round alligator gar (1/day, any size) | `tx-red-river-gar-alligator-zone-1` | `tx-red-river-gar-alligator` |
| May closure (harvest and possession prohibited) | `tx-red-river-gar-alligator-zone-2` | `tx-red-river-gar-alligator-may-closure` |

Variant IDs changed to `tx-red-river-gar-alligator:default` and `tx-red-river-gar-alligator-may-closure:may`.

## Findings

- The two sets are split by date window, not geography. Neither set has `zone` metadata, and the keeper must not ask for a river reach.
- The May closure prose covers the Red River including Lake Texoma and the listed border-county tributaries. The six-county scope and the “Below Lake Texoma” condition note are unchanged.
- The parser previously derived generic `zone-1`/`zone-2` suffixes from the labeled sibling block. It now recognizes the general-rule-plus-May-closure pattern as a date split, preserves the label as the condition note, and emits the new IDs. The existing parser regression test asserts both sets remain unzoned.

## Publication checklist

1. `npx vitest run tests/parse-waterbody.test.ts` — 8 passed.
2. `npm run typecheck` — passed.
3. `npm run validate` — 1,340 sets, 0 errors, 0 warnings.
4. `npm test` — 50 passed.
5. `npm run verify:data` — 102 files, 1,340 published / 0 draft, quotes and numeric claims match.
6. `npm run build` — published dataset built.

## Keeper spot checks

| Case | Result |
| --- | --- |
| Red River alligator gar, 2027-05-15 | Release — May closure |
| Red River alligator gar, 2026-10-15 | Keep — 1/day, any size |
| Red River alligator gar without a zone argument | No zone selector; answer uses the date-matched set |

## Sign-off

- Change requested by: owner review of misleading set names.
- Verification method: source unchanged; parser regression test; data validation, evidence verification, and keeper spot checks.
- No limits, evidence, sources, or effective dates were edited.
