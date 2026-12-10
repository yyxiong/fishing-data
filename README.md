# fishing-data

Normalized, source-linked US fishing regulations data, built to be consumed by static sites and client-side tools (regulation finder, keeper checker, printable cards).

**Status: three states, 1,453 published sets. Texas publishes 1,348 sets for 2026-09-01 to 2027-08-31 (16 statewide plus 1,332 local across 101 waterbodies); Minnesota publishes 17 statewide plus 17 waterbody sets for the 2026-03-01 to 2027-02-28 license year; Michigan publishes 71 waterbody sets across 10 inland trout and salmon lakes for 2026-04-01 to 2027-03-31. The Southeast Texas group page and the two State Parks pages remain index-only, and any species not covered by a published statewide or local set keeps failing closed.** Nothing here is legal advice or an official publication. Always defer to the state agency.

## Why this repo exists

Fishing rules are conditional: the same species has different size and bag limits by waterbody, season, gear and angler type. A flat `species -> min_length` table loses rules and cannot drive a keeper checker. This repo models rules as **regulation set + variants + conditions**, with every published value traceable to a source quote.

## Layout

```
data/
  states/tx/
    state.yml                 # state meta, effective window, possession multiplier
    statewide.yml             # statewide limits (generated from TPWD, published after cross-check)
    notices.yml               # dated closures, emergency orders, and restrictions
    waterbodies/
      index.yml               # official water ids from the exceptions list
      lake-fork.yml           # waterbody rules (curated, published after cross-check)
  species/                    # species catalog (common name, scientific name, aliases)
  sources/                    # official source registry
  changelog/                  # user-facing change entries
docs/
  data-model.md               # field reference and validation rules
  fetch-verify-methodology.md # fetch, cross-check, evidence verification, publication gate
  publishing.md               # publication runbook, refresh hazard, rollback
  verification/               # per-review verification records + template
src/
  schema.ts                   # zod schemas (the data contract)
  load.ts                     # YAML -> typed dataset
  validate.ts                 # cross-file invariants (the publish gate)
  parse/                      # L1 HTML parsers for TPWD
  audit/                      # read-only coverage audit for index-only waterbodies
  fetch/                      # polite fetch + raw snapshot hashing
  build.ts                    # deterministic dist/data/*.json
  diff.ts                     # field-level diff
  cli.ts                      # fetch / parse / validate / build / diff / refresh
tests/                        # vitest suites (synthetic HTML snippets)
raw/                          # snapshots; gitignored, never committed
dist/                         # build output; gitignored
```

## Quick start

```bash
npm ci
npm run typecheck
npm test
npm run validate
```

Network pipeline (writes `raw/` and draft YAML):

```bash
npm run fetch:tx
npm run parse:tx
npm run build
```

After a fetch, inspect one waterbody section-by-section and re-verify published evidence:

```bash
npm run source:sections -- --water 0128
npm run verify:data
```

`verify:data` runs schema validation plus the snapshot/evidence checker; the evidence gate includes both published and draft sets, so a new draft cannot enter the repository without source quotes, and quoted minimum/maximum/slot/bag/possession numbers must match a field in the same file. See [`docs/fetch-verify-methodology.md`](docs/fetch-verify-methodology.md) and the project skill at [`.qoder/skills/fetch-verify-regulations/`](.qoder/skills/fetch-verify-regulations/SKILL.md).

`parse --write` refuses to persist when the parser emits warnings; review each warning, then pass `--allow-warnings` only when it is benign.

Audit the remaining index-only waterbodies before curating them:

```bash
npm run audit:coverage -- --state tx --fetch --report docs/verification/2026-12-04-tx-coverage-audit.md
```

The audit is read-only. It fetches official waterbody pages into gitignored `raw/`, groups sections by rule fingerprint, compares numeric/flag signatures with the statewide page, and writes a Markdown report plus JSON detail under `raw/`. It does not publish data. See [`docs/verification/2026-12-04-tx-coverage-audit.md`](docs/verification/2026-12-04-tx-coverage-audit.md).

Re-parse every curated waterbody and compare its authored species with the source sections:

```bash
npm run audit:curated
```

The curated mode exits non-zero on parser warnings, unrecognized headings, or source species missing from YAML.

Generate complete draft proposals for every index-only waterbody in one pass:

```bash
npm run parse:complete -- --all --write
```

The complete parser models every recognized official section (black bass, catfish, crappie, carp, drum, gar, gear, shad, striped bass, sunfish, trout, walleye, white bass, and informational notes) into structured `draft` sets with field-level evidence. It writes only to `raw/<state>/parsed/waterbodies/`, never to `data/`. Current result: 92 proposals covering 1,208 sets from 94 indexed pages. After review, 1,197 sets from 91 standalone waterbodies were published; the Southeast Texas group page yields sets but stays index-only, and State Parks and Sections of Rivers within State Parks have no harvest sets. Proposals remain review material until their sets and evidence are promoted explicitly.

`npm run refresh` runs fetch, parse (`--write`), validate and build in one pass. The manual workflow `.github/workflows/refresh.yml` does the same in CI and commits `data/` only.

**Do not run `refresh` against a published baseline.** Parsers write every set as `draft` with `verified.by: auto-extract`, so a refresh reverts publication state. See [`docs/publishing.md`](docs/publishing.md) for the current workaround.

Fetch and parse a single waterbody (the page `<h1>` supplies the name; `--name` overrides it):

```bash
npx tsx src/cli.ts fetch --state tx --water 0433
npx tsx src/cli.ts parse --state tx --water 0433 --write
```

If a curated waterbody file already exists, `parse --water` writes its proposal to `raw/<state>/parsed/waterbodies/` instead of overwriting it.

Field-level diff against another local data directory:

```bash
npx tsx src/cli.ts diff --base /path/to/old/data --fail-on-change
```

Build preview including drafts:

```bash
npx tsx src/cli.ts build --include-draft
```

## Pipeline

```
discover -> fetch (polite, identified UA, rate limited)
         -> raw snapshot (private, sha256 + fetched_at)
         -> parse (structured waterbody sections; outputs stay draft)
         -> zod + cross-file invariants
         -> human diff review
         -> status=published
         -> dist/data/*.json (site + tools consume the same JSON)
```

- **L1 parser** covers the statewide limits page and the exceptions list.
- **Complete waterbody parser** models all recognized official sections into structured `draft` sets with field-level evidence. Unknown headings, ambiguous prose, and group pages are warned, not guessed. Seasonal windows are detected and split explicitly, never silently collapsed.
- **Fail closed**: validation errors block `npm run build`; a drop in statewide set count aborts `parse` unless `--allow-structural-change` is passed. Upstream structure changes surface as warnings and must be reviewed before publishing.

## Documentation

- [`docs/data-model.md`](docs/data-model.md) — YAML/JSON field reference, date-window and size semantics, validation rules.
- [`docs/fetch-verify-methodology.md`](docs/fetch-verify-methodology.md) — official-source fetch and accuracy-verification method.
- [`docs/publishing.md`](docs/publishing.md) — publication gate, step-by-step runbook, refresh hazard, rollback.
- [`docs/verification/`](docs/verification/) — review records, coverage audit, and the template for future records.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — local setup, change workflow, PR checklist.

## Data model

`src/schema.ts` is the single contract:

- `RegulationSet`: state/waterbody x species or group x effective window x status.
- `RuleVariant`: conditions (`date_window`, gear, bait, angler type, optional `decision_impact`) + size, bag, season, reporting.
- `Source`: publisher, URL or URL pattern, fetch time, snapshot hash.
- `Evidence`: `field_path` + verbatim `quote` + `locator`.

Invariants enforced by `npm run validate`:

- published sets need a source, `verified_at/by`, and at least one evidence quote per variant;
- `slot_*` and `min/max` are mutually exclusive;
- size ranges are sane (0–100 in);
- `possession >= daily` unless `bag.possession_exception: true`;
- species, sources and waterbody ids must exist in their catalogs/index;
- effective windows and date windows are well-formed.

## Publication and review

Unreviewed seed data stays `draft`. A set becomes `published` only after its values are checked against the official page and `verified.by` records the review method. Agent-assisted source cross-checks use `verified.by: source-crosscheck`; public indexing still requires the site-level review gates. The build excludes drafts by default.

Corrections belong in the YAML **and** the parser/fixtures that produced it; otherwise the next refresh will overwrite the correction.

## Snapshot policy

Raw HTML/PDF is never committed. `raw/` holds snapshots locally/CI only; the public repo carries normalized facts, short evidence quotes, source URLs and snapshot hashes. See `NOTICE`.

## Adding a state or waterbody

1. Register sources in `data/sources/`.
2. Add `data/states/<code>/state.yml`.
3. Add or extend a parser under `src/parse/`; add a fixture and tests.
4. Fetch, parse with `--write`, review the diff, then publish manually per [`docs/publishing.md`](docs/publishing.md).
5. Add a changelog entry and a verification record.

## License

- **Code:** MIT; see [`LICENSE`](LICENSE).
- **Structured derived dataset:** CC BY 4.0; see [`LICENSE-DATA`](LICENSE-DATA) for the scope, full legal code, and attribution requirements.
- **Not covered:** official regulation text, agency publications, short evidence quotations, agency names/marks/logos, images, the Creelwise name/logo/site design, and third-party marks. Official material remains with the agency that issued it.

Suggested attribution: “Regulation data from Creelwise (https://creelwise.com), derived from official agency publications. CC BY 4.0. Retrieved YYYY-MM-DD. Changes: describe any modifications.” See [`NOTICE`](NOTICE) for details. This project is not affiliated with or endorsed by any agency.
