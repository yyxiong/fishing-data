# TX curated coverage gaps — 2026-12-04

Scope: close the gaps surfaced by the new curated coverage audit and make the parser stop inventing zones from unlabeled sibling source blocks. This is a data-correction and tooling change; it adds two published sets and two explicit species-coverage links.

This is not legal advice and does not replace the official TPWD page.

## What changed

- `tx-caddo-catfish-flathead`: added the flathead rule the source page lists beside channel/blue catfish — 18 in minimum, 10 daily, 10 possession.
- `tx-community-fishing-lakes-red-drum`: added red drum under the published community all-species note (5 fish combined, 14 in black-bass exception, pole and line only), matching the existing modeled species on that page.
- `tx-sabine-river-striped-bass` and `tx-toledo-bend-striped-bass`: added `covers_species_ids: [hybrid-striped-bass]`; both headings explicitly cover striped bass "and their Hybrids."
- Parser: sibling `<dd>` blocks are treated as zones only when at least one carries a `<strong>` label; unlabeled siblings merge into one prose block (fixes Caddo's channel/flathead split).
- Parser: catfish sections that contain only flathead text no longer emit an empty channel set; the black-bass daily-bag phrase accepts "Daily bag for all black bass species is 8 bass in any combination"; a May closure with explicit source prose no longer raises the generic geographic warning.
- Curated audit recognizes "Community Fishing Lake" headings and treats the group page category as known.

## Checks

```sh
npm run typecheck
npm test             # 9 files, 50 tests
npm run validate     # OK: 1 state, 1,340 sets, 0 errors, 0 warnings
npm run verify:data  # 102 files, 1,340 published + 0 drafts, 3,876 quotes, 2,553 numeric claims
npm run build        # 3 files, 1,340 published
npm run audit:curated # 101 curated waterbodies: 0 parser warnings, 0 missing source species, 0 unrecognized sections
```

Evidence was checked against the raw snapshots fetched 2026-12-03 (Caddo `6d8264554621`, Community Fishing Lakes `83a4e44b3d02`, Sabine River `6be00da3f27c`, Toledo Bend `09e6949aa170`). Numeric claims in every evidence quote match a field in the same YAML file; the verifier was calibrated by temporarily changing a Caddo bag value and confirming a failure before reverting it.

## Keeper and site

- New E2E cases: Caddo flathead 17 in releases and 18 in keeps with 10 per day / 10 possession; Toledo Bend hybrid striped bass resolves to the local striped rule.
- The keeper now fails closed when the selected date is outside the matched rule's effective window (covered in `creelwise/docs/reference/keeper-engine.md` and the E2E suite).
- `creelwise` check, 58 unit tests, build, and 84 E2E tests pass; synced totals are 1,340 published / 0 draft.
