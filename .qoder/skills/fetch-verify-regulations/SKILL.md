---
name: fetch-verify-regulations
description: Fetch official fishing-regulation pages and verify fishing-data YAML accuracy. Use when pulling TPWD/state pages, adding or correcting regulation sets, checking evidence quotes or snapshot hashes, preparing verification records, or running the publication gate in fishing-data.
---

# Fetch and verify regulations

## Overview

Use the existing `fishing-data` CLI plus the bundled source viewer and evidence verifier to turn an official regulation page into reviewed YAML and to prove that published records still match the raw snapshot. This skill is project-specific: run it from the `fishing-data` repository root.

Read first:

1. `docs/fetch-verify-methodology.md` — the full operating method.
2. `docs/publishing.md` — publication gate and current baseline.
3. `docs/data-model.md` — schema and size/bag semantics.

## Workflow

### 0. Triage remaining coverage

Before curating a new waterbody, check the latest coverage audit:

```sh
npm run audit:coverage -- --state tx --fetch --report docs/verification/YYYY-MM-DD-tx-coverage-audit.md
```

The audit is read-only. Use its template clusters to reuse reviewed rule patterns, its local candidates to find sections that differ from statewide, and its group-page split to avoid modeling State Parks or regional pages as ordinary lakes. The audit is not evidence; each published page still needs its own quote and snapshot.

### 1. Fetch the official page

```sh
npm run fetch:tx -- --water <official_water_id>
```

For statewide and exceptions-index refreshes only, omit `--water`. Raw HTML and `.meta.json` files land under `raw/tx/` and are gitignored.

Minnesota uses the Revisor pages, not the DNR HTML/PDF:

```sh
npm run fetch:mn
```

This writes `raw/mn/<source_id>.html` for 6262.0200, 6264.0300, 6264.0400, and 97A.411. Do not bypass a 403 or substitute a third-party mirror; keep `mn-dnr-licenses` as a link-only source.

### 2. Read the sections

```sh
npm run source:sections -- --water <official_water_id>
```

Use the printed headings, URL, fetch time, and sha256 as the review baseline. The viewer is for waterbody pages; for statewide data use the parse dry run and inspect the source directly.

### 3. Parse as a dry run

```sh
npx tsx src/cli.ts parse --state tx --water <official_water_id>
```

Read every warning. Do not use `--write` until the section model and numeric values are understood. Never use `--allow-structural-change` without a deliberate diff review.

### 4. Model the rule

- Map each source section to an exact `species_id` or `species_group`.
- Use `covers_species_ids` only for species explicitly named by the source section.
- Do not infer coverage from aliases.
- Use `max_exclusive: true` for "less than N" rules; plain `max` is inclusive.
- Use `slot_min_inclusive` / `slot_max_inclusive` when the source says the endpoints must be released; otherwise slot endpoints are retainable.
- `min` may coexist with `slot_*`; `max` may not.
- Use absolute `YYYY-MM-DD..YYYY-MM-DD` windows for seasons derived from holidays or a license year, and record the conversion in the verification note.
- `statewide` sets may carry a `zone`; require the user to choose a zone instead of inferring a waterbody's zone.
- Keep numeric sublimits in `bag.note`; the checker evaluates one fish at a time.
- Store gear/bait/angler restrictions in `conditions`. Mark `decision_impact: blocking` when the condition can change whether harvest is allowed; leave other conditions advisory.
- Cite inherited statewide values with `evidence.source_id`, even inside a waterbody file; do not attribute a 6262 number to a 6264 page.
- If the source does not state a rule for a species, leave it uncovered and document the fallback.

### 5. Verify evidence and snapshots

```sh
npm run verify:data
npm run verify:data -- --state mn
```

The bundled verifier checks every included set's evidence quote against the raw snapshot selected by `evidence.source_id ?? set.source_id`, and compares each YAML snapshot hash with the raw file. Without `--state` it walks every `data/states/*/state.yml`; use `--state` while curating one state. It also extracts numeric claims from quotes (minimum/maximum length, slot bounds, daily bag, possession, one-over notes) and fails when neither the cited variant nor another variant in the same file has that value. `verify:data` runs it with `--include-draft`, so both published and draft sets are gated; a draft cannot be committed without evidence quotes. Add `--include-draft` when running `verify:evidence` directly.

```sh
npm run verify:evidence -- --strict-snapshot
```

Use strict mode when the YAML is expected to be byte-for-byte tied to the current raw file.

If a quote is missing, fix the quote or remove the unsupported claim. Do not weaken the verifier. If the hash changed but values did not, update snapshot metadata and note the re-fetch; if values changed, perform a new field-by-field review.

### 6. Run the data gate

```sh
npm run typecheck
npm run validate
npm test
npm run build
```

`validate` must be zero-error and `build` must emit published records only.

### 7. Record and changelog

Add or amend `docs/verification/YYYY-MM-DD-<state>[-<waterbody>].md`, update `docs/verification/README.md`, and add a `data/changelog/YYYY-MM-DD.yml` entry. Include source URLs, hash prefixes, per-section comparisons, findings, commands, and keeper spot checks.

### 8. Site check (only when publishing to the site)

```sh
cd ../creelwise
npm run sync:data:published
npm run check
npm test
npm run build
npm run test:e2e
```

Do not commit, push, merge, or deploy unless the owner explicitly requests it.

## Bundled scripts

| Script | Purpose |
| --- | --- |
| `scripts/show-source-sections.ts` | Print waterbody `<dt>/<dd>` sections with source URL and snapshot hash |
| `scripts/verify-evidence.ts` | Fail if a published evidence quote is absent from the source snapshot or a quoted limit has no matching field; warn on snapshot-hash drift |
| `scripts/numeric-claims.ts` | Pure claim extraction/comparison used by the verifier and its unit tests |
| `npm run audit:coverage` | Read-only index-only coverage audit and template clustering |

The verifier maps `tx-tpwd-waterbody` to the waterbody snapshot and `tx-tpwd-freshwater-bag-length-limits` to the statewide snapshot. Other states read `raw/<state-dir>/<source_id>.html`; add a mapping only when a state's fetch layout differs from that convention.

## Hard rules

- Official agency sources only; never bypass access controls, CAPTCHA, robots rules, or terms.
- Keep quotes short and verbatim with a locator; never copy whole pages.
- Never commit `raw/`, secrets, or official logos/images.
- Keep unverified sets `draft`; index-only waterbodies stay fail-closed.
- Do not backdate verification or silently rewrite old records.
- When coverage is missing, surface the gap rather than guessing.
- Check the executive orders index and alligator gar closure page on each refresh. Add a notice only when it names an indexed waterbody (or is statewide), has a verbatim quote, and carries a date range; keep unrelated WMA or saltwater orders out until those waters are modeled.
