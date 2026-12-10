# Fetch and verify methodology

How to pull official fishing-regulation pages into `fishing-data`, turn them into reviewed YAML, and prove that published records still match the source. This is the operating method behind `docs/publishing.md` and `docs/verification/`.

## Non-negotiables

- Use official agency pages only. Do not use third-party summaries as the source of record.
- Do not bypass access controls, CAPTCHA, robots rules, login walls, or terms of use.
- Quote sparingly. Evidence is a short verbatim excerpt plus a locator, not a copied page.
- Never commit `raw/` snapshots, tokens, or downloaded official images/logos.
- Keep unverified data `draft`. Publish only after a field-by-field review and an owner request.
- When coverage is missing, keep the keeper fail-closed instead of guessing.
- Never backdate `verified.at` or silently rewrite an old verification record.

## Status and gates

| State | Meaning | Keeper behavior |
| --- | --- | --- |
| Index-only | Official waterbody id/link only; no local sets loaded | Returns `unknown`; no statewide fallback |
| `draft` | Parsed or hand-written, not source-crosschecked | Not emitted by production builds |
| `published` | Reviewed, evidenced, validated, changelogged, owner-approved | Emitted to the site |

A `published` set needs all of the following:

1. Exact source page and snapshot metadata.
2. At least one evidence quote + locator for every variant.
3. `verified.at` review date and `verified.by: source-crosscheck`.
4. `npm run validate` and `npm run verify:evidence` clean for the intended scope.
5. A verification record and changelog entry.
6. Explicit instruction to publish. Public indexing is a separate site-level gate.

## Coverage triage for index-only waterbodies

A waterbody with no curated YAML is index-only and fails closed. Plan the work in batches instead of hand-writing each page from scratch:

```sh
npm run audit:coverage -- --state tx --fetch --report docs/verification/YYYY-MM-DD-tx-coverage-audit.md
```

The command is read-only. It fetches official pages into gitignored `raw/`, extracts section headings and numeric/flag fingerprints, compares them with the statewide page, and writes a Markdown report plus JSON detail under `raw/<state>/audit/`.

Use the report to:

- separate standalone waterbodies from group/special pages;
- identify sections that differ from the statewide baseline;
- group identical section templates across waterbodies so one review can be applied to many pages;
- pick a first batch by traffic and rule complexity.

The audit is triage, not verification. A baseline-like fingerprint still needs a per-page evidence quote and snapshot before publication. A local candidate is a prompt to read the section, not a modeled rule.

### Complete proposals

Model every official section for each waterbody in one pass instead of curating one species at a time:

```sh
npm run parse:complete -- --state tx --water 0061 --write
npm run parse:complete -- --all --write
```

The complete parser handles the known section templates and writes draft proposals under gitignored `raw/<state>/parsed/waterbodies/`. It never writes under `data/`. It skips waterbodies that already have a curated file unless `--force` is passed. Current Texas result: 92 proposals and 1,208 draft sets. Southeast Texas is a group page and is excluded from waterbody promotion; State Parks and Sections of Rivers within State Parks have no harvest sets.

Review the proposals before promotion:

1. Re-read each page's sections against the proposal and confirm species coverage, size semantics, bag sublimits, date windows, and gear/notes.
2. Assemble the proposals into a temporary data copy and run the normal validator, so duplicate scopes and schema issues surface before touching `data/`.
3. Promote reviewed files one waterbody at a time; keep `status: draft`, then verify evidence and record the review as usual.

Proposals are raw working material in `raw/` and must not be committed, published, or copied into `data/` without field-by-field review.

Before publishing a partially curated waterbody, remember that the keeper currently falls back to statewide rules for species the waterbody file does not cover. Either model every official section for that waterbody in one batch, or add an explicit partial-coverage state first.

## Workflow

### 0. Preflight

```sh
git status --short
```

Confirm the state, season/effective window, and whether you are adding a new record or correcting an existing one. Read the current waterbody YAML before touching it.

### 1. Fetch the official page

```sh
# Statewide + exceptions index + one waterbody
npm run fetch:tx -- --water 0128

# Statewide and exceptions index only
npm run fetch:tx

# Minnesota Revisor rule pages (6262.0200, 6264.0300, 6264.0400, 97A.411)
npm run fetch:mn

# Michigan DNR ArcGIS trout and salmon feature table (10 MDNRIDs)
npm run fetch:mi
```

`fetch` writes hashed HTML and metadata under `raw/<state>/`. These files are local working material and are gitignored. Record the URL, fetch time, and sha256 from the `.meta.json`. For states without a dedicated parse/fetch pipeline, fetch only the source URLs already listed in `data/sources/`; do not add a scraper just to work around an unavailable agency page. Michigan's `michigan.gov` regulation page and PDF return `403` to automated requests; do not bypass that gate. The official ArcGIS feature layer is the machine-readable source, and the license page is link-only.

### 2. Read the source by section

```sh
npm run source:sections -- --water 0128
```

This prints each `<dt>/<dd>` section with its heading, source URL, fetch time, and hash. Compare section headings to the species/section model before extracting any number.

For statewide pages, read the page directly or use the parse dry run below; the structured section viewer is intentionally waterbody-only.

### 3. Parse as a dry run

```sh
npx tsx src/cli.ts parse --state tx --water 0128
```

Read every warning. The parser now emits structured draft sets for each recognized section with field-level evidence. It is still not an automatic publisher: unknown headings, ambiguous prose, and affected group pages surface as warnings. Use `--write` only after reviewing the diff, and do not use `--allow-structural-change` casually.

### 4. Model the rule deliberately

For every source section decide:

- Which exact species or group receives the rule.
- Whether a combined section needs `covers_species_ids`; never infer coverage from aliases.
- Whether the size rule is a minimum, an inclusive maximum, a strict maximum (`max_exclusive`), or a protected slot.
- Whether a numeric sublimit belongs in `bag.note` rather than `bag.daily`.
- Whether a date window, gear/bait condition, reporting duty, or closure note applies.
- Whether the source file simply does not state a rule for a species; do not invent one.

Use the existing YAML patterns in `data/states/tx/waterbodies/` and the field contract in `docs/data-model.md`.

### 5. Verify evidence and snapshots

```sh
npm run verify:data
npm run verify:data -- --state mn
```

`verify:evidence` checks every published and draft set against the raw snapshot selected by `source_id` (`verify:data` passes `--include-draft`):

- without `--state`, it discovers every directory under `data/states/` that has a `state.yml`; `--state mn` limits the run while a new state is being curated;
- resolves each evidence quote through `evidence.source_id ?? set.source_id`, so a waterbody set can cite its local 6264 page for one field and the statewide 6262 page for an inherited value;
- confirms that each evidence quote appears in the current raw page after whitespace/typography normalization;
- extracts numeric claims from each quote (minimum/maximum length, slot bounds, daily bag, possession limit) and fails when neither the cited variant nor any other variant in the same YAML file carries that value;
- confirms each data file's recorded `snapshot.sha256` matches its raw snapshot;
- warns when a re-fetch changed the hash (use `-- --strict-snapshot` when the YAML must be byte-for-byte tied to the raw file).

Texas keeps its legacy mapping (`tx-tpwd-waterbody` to the waterbody snapshot, `tx-tpwd-freshwater-bag-length-limits` to the statewide snapshot). Other states read `raw/<state-dir>/<source_id>.html` and fail with the expected fetch command when the file is absent.

Michigan uses one shared ArcGIS HTML snapshot for all 10 lakes. The generic verifier proves that a quote appears somewhere on that page, which is not enough when several lakes publish the same field row. Run the Michigan-specific verifier after the generic gate:

```sh
npm run verify:mi
```

It parses the shared snapshot per feature table, matches each waterbody's `official_water_id` to exactly one active record, and rejects a quote unless it appears inside that lake's own table. It also checks the lake type, season window, modeled species set, per-species minimum, daily/possession mapping, and tackle note.

This is a local gate: `raw/` is gitignored, so it requires a fresh local fetch and should not be added to CI without a snapshot artifact.

If the page changed after the last fetch, re-check the values before updating snapshot metadata. If only the hash changed and the quoted values are unchanged, update the snapshot and say so in the verification record; if a value changed, perform a new review and add a changelog entry.

### 6. Validate and build

```sh
npm run typecheck
npm run validate
npm test
npm run build
```

`validate` must report zero errors. `build` must emit only published records unless you explicitly requested a draft build.

### 7. Record the verification

Create or amend `docs/verification/YYYY-MM-DD-<state>[-<waterbody>].md` with:

- scope and effective window;
- exact source URLs and snapshot hash prefixes;
- one row per section/set with the value checked and match/mismatch;
- findings, coverage gaps, and any fallback behavior;
- commands and results;
- keeper spot checks;
- who requested publication and the review method.

Add the record to `docs/verification/README.md`.

### 8. Changelog and site check

Add an entry under `data/changelog/YYYY-MM-DD.yml`, then sync into the site only after the data checks pass:

```sh
cd ../creelwise
npm run sync:data:published
npm run check
npm test
npm run build
npm run test:e2e
```

Do not commit, push, merge, or deploy unless the owner explicitly asks.

## Accuracy rules by data shape

| Shape | Rule |
| --- | --- |
| Inclusive bound | `min` / `max`; a fish exactly at the bound is retainable |
| Strict maximum | `max` + `max_exclusive: true`; exactly at `max` is released |
| Protected slot | `slot_min` / `slot_max`; interior releases, both boundaries retainable unless a boundary is marked inclusive |
| Inclusive slot endpoints | `slot_min_inclusive: true` / `slot_max_inclusive: true`; that endpoint joins the release slot, as in Minnesota’s “20 to 26 inches, inclusive” |
| Minimum plus slot | `min` may coexist with `slot_*`; `max` may not. Use for “keep from 14 inches, release 18–26, one over 26 allowed” |
| Relative season | `MM-DD..MM-DD` or `MM-DD..MM-last` for recurring calendar dates |
| Computed season | Absolute `YYYY-MM-DD..YYYY-MM-DD` computed from a holiday or license year (e.g. Minnesota’s Saturday two weeks before Memorial Day); record the conversion in the verification note |
| Statewide zone | A `statewide` set may carry `zone: { key, label }`; the keeper asks the user to choose instead of assigning a waterbody to a zone automatically |
| Empty statewide | A state may publish `statewide.yml` with `sets: []`; the verifier skips its missing snapshot and still verifies every waterbody. Michigan v1 uses this shape |
| Daily possession limit | When the source publishes one DPL figure for daily and possession, store it in both fields and set `possession_multiplier: 1`; do not double it |
| Named-species limit | Model only species the limit text names. A minimum-length field for an unnamed species is not evidence of a bag limit |
| Numeric sublimit | Keep the base daily/possession number; put the sublimit in `bag.note` |
| Combined section | One set with `covers_species_ids`; also give coverage its own exact set or leave fallback visible |
| Combined bag | `combination_key` is display context only; the keeper does not sum mixed catches |
| Gear/bait/angler | Store in `conditions`; set `decision_impact: blocking` only when the condition can change whether harvest is allowed (the keeper then fails closed), otherwise leave it advisory |
| Missing species | Do not infer. Document the fallback or coverage gap in the verification record |
| Unloaded waterbody | Keep index-only; fail closed rather than apply statewide rules |

## Failure handling

- **Missing raw snapshot:** run `fetch`, then re-run the verification. Do not hand-write a hash.
- **Quote not found:** treat it as a provenance failure. Find the exact contiguous source text, fix the quote, or remove the unsupported claim.
- **Hash changed, values unchanged:** update snapshot metadata and note the re-fetch.
- **Hash changed, values changed:** stop publication, compare field by field, correct YAML, and add a changelog entry.
- **Parser warning or ambiguous prose:** keep the set `draft` and extract manually.
- **Site regression after sync:** fix the data, rebuild, and redeploy; do not patch generated output by hand.

## Checklist

- [ ] Official page fetched for the exact waterbody or statewide scope.
- [ ] Sections mapped to species/groups; no inferred coverage.
- [ ] Size, bag, season, reporting, and conditions modeled correctly.
- [ ] Every variant has a short verbatim quote and locator.
- [ ] `npm run verify:data` passes for the scope (snapshot warning explained).
- [ ] `npm run typecheck`, `npm run validate`, `npm test`, `npm run build` pass.
- [ ] Verification record, README index, and changelog updated.
- [ ] Site sync/build/E2E pass if the data is being published to the site.
- [ ] No raw snapshots, secrets, or official imagery committed.

## Related documents

- `docs/publishing.md` — publication gate and current baseline
- `docs/data-model.md` — executable field contract and semantics
- `docs/verification/README.md` — verification record template
- `.qoder/skills/fetch-verify-regulations/SKILL.md` — agent workflow shortcut
