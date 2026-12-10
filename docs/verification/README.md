# Verification records

One file per review: `YYYY-MM-DD-<state>[-<waterbody-slug>].md`. These records support the `verified.by: source-crosscheck` label on published sets. They are not legal opinions and do not replace the official source.

## Why record it

- The YAML says `published`; this file says what was compared, when, and against which page.
- A future refresh or correction can be checked against the same baseline.
- Reviewers can see known coverage gaps instead of assuming full coverage.

## Required content

1. **Scope** — state, waterbodies, species, effective window.
2. **Sources checked** — publisher, exact URL, fetched date, and whether the page was reached. Record snapshot hashes if snapshots are stored.
3. **Record-by-record comparison** — one row per published set or source section, with the value checked and a match/mismatch result.
4. **Findings** — numeric corrections, combined-section handling, coverage gaps, index-only waterbodies.
5. **Publication checklist** — commands run and their results.
6. **Spot checks** — keeper decisions against the published build for boundaries, seasons, fallback, unknown coverage, and effective-date warnings.
7. **Sign-off** — who requested publication, the review method, and what remains before public indexing.

## Template

```markdown
# <STATE> verification record — YYYY-MM-DD

Scope: ...

## Sources checked

| Source | URL | Result |
| --- | --- | --- |
| ... | ... | Reached; states "..." |

## Records (N)

| Species / section | Rule | Source notes |
| --- | --- | --- |
| ... | ... | Matches |

## Findings and limits

- ...

## Publication checklist

1. `npm run validate` — ...
2. `npm test` — ...
3. `npm run typecheck` — ...
4. `npm run build` — ...
5. `npm run sync:data:published` — ...
6. Keeper spot checks — ...

## Keeper spot checks

| Case | Result |
| --- | --- |
| ... | ... |

## Sign-off

- Publication requested by: ...
- Verification method: ...
- Recommended before public indexing: ...
```

## Rules

- Quote sparingly. Short verbatim passages plus links, not copied pages.
- If a value cannot be confirmed, keep the set `draft` and say why.
- Record the review date as `verified.at`; do not backdate.
- A later correction gets its own record or an amendment section; do not rewrite history silently.

## Metadata reviews

| Record | Scope |
| --- | --- |
| [`2026-12-08-tx-waterbody-metadata.md`](./2026-12-08-tx-waterbody-metadata.md) | TPWD Lake Finder region for 66 waterbodies; county text for 38; no regulation values changed |

## Coverage audits

Coverage audits are planning artifacts, not verification records. They classify index-only waterbodies, count sections, and group rule fingerprints so the next curation batch can be scoped. They do not publish data and do not satisfy the evidence gate for any set.

| Audit | Scope |
| --- | --- |
| [`2026-12-04-tx-coverage-audit.md`](./2026-12-04-tx-coverage-audit.md) | 94 index-only TX pages: 91 standalone waterbodies, 3 group/special pages, 725 rule sections, 30 section templates |

## Existing records

| Record | Scope |
| --- | --- |
| [`2026-12-10-mi.md`](./2026-12-10-mi.md) | MI 10 inland trout and salmon lakes (71 sets), 2026-04-01 to 2027-03-31; empty statewide file, official ArcGIS feature source, last-Saturday-April window, per-lake evidence scoping |
| [`2026-12-10-tx-sabine-river-zones.md`](./2026-12-10-tx-sabine-river-zones.md) | Sabine River (20 sets); splits upstream and Toledo Bend downstream rules, adds zone selectors, inherits statewide minimums only where the local page is silent |
| [`2026-12-10-mn.md`](./2026-12-10-mn.md) | MN statewide (17 sets) + 11 waterbodies (17 sets), 2026-03-01 to 2027-02-28; absolute season windows, statewide zones, inclusive slots, mixed-source evidence |
| [`2026-12-03-tx.md`](./2026-12-03-tx.md) | TX statewide (16) + Lake Fork (12), 2026-09-01 to 2027-08-31 |
| [`2026-12-03-tx-toledo-bend.md`](./2026-12-03-tx-toledo-bend.md) | Toledo Bend (12) |
| [`2026-12-03-tx-sam-rayburn.md`](./2026-12-03-tx-sam-rayburn.md) | Sam Rayburn (12) |
| [`2026-12-03-tx-texoma.md`](./2026-12-03-tx-texoma.md) | Lake Texoma (17); amended 2026-12-07 for the alligator gar year-round default and finite-window precedence |
| [`2026-12-03-tx-conroe.md`](./2026-12-03-tx-conroe.md) | Lake Conroe (13) |
| [`2026-12-03-tx-exception-waters.md`](./2026-12-03-tx-exception-waters.md) | Caddo (10), Livingston (11), Sabine River (12), Community Fishing Lakes (14), Falcon (12); amended 2026-12-04 for evidence provenance |
| [`2026-12-04-tx-batch-waterbodies.md`](./2026-12-04-tx-batch-waterbodies.md) | 91 standalone waterbodies promoted as draft (1,197 sets); zero harness gate failures; Southeast Texas group page and the two State Parks pages excluded |
| [`2026-12-04-tx-keeper-spotcheck.md`](./2026-12-04-tx-keeper-spotcheck.md) | Keeper spot checks for 101 waterbodies (91 draft + 10 published), 5,658 decisions, 0 boundary failures; 5 geographic-zone pages held; Red River May closure and statewide snapshot resolved |
| [`2026-12-04-tx-batch-waterbodies-publish.md`](./2026-12-04-tx-batch-waterbodies-publish.md) | Published the 1,197 batch sets; 1,338 total published, 3,872 evidence quotes verified; added zone selectors for five rivers and 5,704 keeper checks with 0 failures |
| [`2026-12-04-tx-condition-impact.md`](./2026-12-04-tx-condition-impact.md) | Modeled blocking vs advisory gear conditions; marked the two Guadalupe River trout zones as harvest-blocking so the keeper fails closed |
| [`2026-12-04-tx-notices-overlay.md`](./2026-12-04-tx-notices-overlay.md) | Dated closure and emergency-order overlay; production ships empty after checking the executive orders and alligator gar pages; keeper matching covered by fixtures |
| [`2026-12-04-tx-curated-coverage-gaps.md`](./2026-12-04-tx-curated-coverage-gaps.md) | Closed curated-audit gaps (Caddo flathead, CFL red drum, Sabine/Toledo hybrid coverage); parser no longer invents zones from unlabeled sibling blocks; 1,340 published sets |
| [`2026-12-07-tx-red-river-gar-set-ids.md`](./2026-12-07-tx-red-river-gar-set-ids.md) | Naming-only correction for Red River alligator gar: year-round and May-closure set IDs no longer use misleading zone suffixes; parser emits the same date-split names |
