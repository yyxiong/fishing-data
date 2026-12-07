# Contributing

This repo holds normalized fishing regulations extracted from official state publications. Changes that affect published values are held to a source-verification gate.

## Before you start

- Read `README.md` for the pipeline and `docs/data-model.md` for the YAML/JSON contract.
- Published values must be traceable to an official page with a short verbatim quote. Third-party summaries are hints only, never authority.
- Do not copy official prose at length, images, seals, or agency logos.
- Do not bypass access controls, CAPTCHA, robots, or terms when fetching. Respect rate limits.
- Never commit `raw/` snapshots, `dist/` output, or secrets.

## Local setup

```bash
npm ci
npm run typecheck
npm test
npm run validate
```

## Making a change

1. **Data-only change** (new waterbody, corrected limit, evidence fix): edit the YAML under `data/`, keep or add the evidence quote, then run `npm run validate` and `npm test`.
2. **Parser or schema change**: update the parser and the fixture/test that covers it. A data correction that is not reflected in the parser will be overwritten on the next refresh.
3. **Publication**: follow `docs/publishing.md`. A set becomes `published` only after a field-by-field comparison against the official source, `verified.at`/`verified.by`, and evidence on every variant. Add a changelog entry under `data/changelog/`.

## Pull request checklist

- [ ] `npm run typecheck`, `npm test`, `npm run validate`, `npm run build` all pass.
- [ ] New or changed published values have evidence quotes and locators.
- [ ] `verified.by` describes the real review method (`source-crosscheck`, not `auto-extract`).
- [ ] Changelog entry added for user-visible changes.
- [ ] No raw snapshots, built JSON, secrets, or agency assets in the diff.
- [ ] Docs updated when the contract or workflow changes.

## Adding a state

1. Register sources in `data/sources/`.
2. Add `data/states/<code>/state.yml` with agency, effective window, and source ids.
3. Add or extend a parser under `src/parse/`, plus a fixture and tests.
4. Fetch, parse with `--write`, review the diff, then publish manually.
5. Add a changelog entry and a verification record.

## Licensing

Code is MIT (`LICENSE`). The structured derived dataset is CC BY 4.0 (`LICENSE-DATA`), including the attribution requirements and exclusions for official text, evidence quotations, agency marks, and logos. See `NOTICE` for source attribution.
