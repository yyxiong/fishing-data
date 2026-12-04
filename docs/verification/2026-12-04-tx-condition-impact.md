# TX condition impact — 2026-12-04

Scope: mark gear or bait conditions that can change whether harvest is allowed, so the keeper fails closed instead of returning a confident Keep. This is a data-model and keeper-behavior change; no new regulation sets were imported.

This is not legal advice and does not replace the official TPWD page.

## What changed

- `variant.conditions` accepts an optional `decision_impact` of `advisory` or `blocking`. It requires at least one of `gear`, `bait`, or `angler_type`.
- Omitted `decision_impact` is treated as advisory: the condition is displayed and the keeper shows a warning, but the Keep/Release answer is unchanged.
- Two Guadalupe River trout sets now carry `decision_impact: blocking`:
  - `tx-guadalupe-river-trout-zone-2` (Trout Zone 1)
  - `tx-guadalupe-river-trout-zone-3` (Trout Zone 2)
  Both carry the source sentence “Harvest of trout is by artificial lures only.”
- The waterbody parser emits `decision_impact: blocking` when it extracts that sentence.
- The keeper returns “Check the source — harvest method restriction” when a fish passes the size rule but a blocking condition applies. It still returns Release when the fish fails a size rule, because release is safe regardless of gear.
- The keeper lists non-blocking gear/bait conditions in a “Gear or bait rule — not used in this answer” warning.
- Rule cards and regulation tables label blocking conditions as harvest method restrictions.

## Checks

```sh
npm run typecheck
npm test            # 7 files, 34 tests
npm run validate    # OK: 1 state, 1,338 sets, 0 errors, 0 warnings
npm run verify:data # 102 files, 1,338 published + 0 draft, 3,872 quotes
```

The evidence quotes for both blocking sets were rechecked against the 2026-12-04 raw snapshots. No quote text changed.

## Limits

- Only one blocking condition pattern is currently modeled. Other gear, bait, and angler conditions remain advisory until reviewed.
- Catch-and-release and no-harvest rules continue to use `bag.daily: 0`.
- Temporary closures and emergency orders are not modeled; that needs a dated notices overlay.
- Field verification of the artificial-lures rule remains the angler’s responsibility; this record only models the published text.
