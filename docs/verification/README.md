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

## Existing records

| Record | Scope |
| --- | --- |
| [`2026-12-03-tx.md`](./2026-12-03-tx.md) | TX statewide (16) + Lake Fork (12), 2026-09-01 to 2027-08-31 |
