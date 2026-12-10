# Data model

Reference for the YAML files under `data/`. `src/schema.ts` is the executable contract; this document explains the intent behind each field and the rules that `npm run validate` enforces.

## Files

| Path | Contents |
| --- | --- |
| `data/states/<code>/state.yml` | State meta: agency, URL slug, effective window, possession multiplier, source ids |
| `data/states/<code>/statewide.yml` | Statewide regulation sets + source snapshot; `sets` may be empty when a state publishes only waterbody rules (Michigan v1) |
| `data/states/<code>/waterbodies/index.yml` | Official waterbody ids from the exceptions list (index-only entries) |
| `data/states/<code>/waterbodies/<slug>.yml` | Curated waterbody regulation sets + source snapshot |
| `data/states/<code>/notices.yml` | Dated temporary closures, emergency orders, and restrictions |
| `data/species/core.yml` | Species catalog: id, common name, scientific name, aliases, group |
| `data/sources/<id>.yml` | Source registry: publisher, URL or URL pattern, snapshot hash |
| `data/changelog/YYYY-MM-DD.yml` | User-facing changelog entries |

## State meta

`state.yml` carries the state code, a URL `slug` (`texas`, `minnesota`, `michigan`), agency name and URL, the license-year effective window, the possession multiplier, and the list of sources the state may cite. Slugs must be unique across states and use lowercase letters, digits, and dashes; the site uses them for `/<slug>/...` routes instead of deriving a path from the display name. A state may list a link-only source such as a license page in `source_ids`; that source is display evidence and cannot back a regulation set.

## Waterbody names

`name` is the waterbody's official detail-page H1 (for example, "Tucker"). `aliases` holds the label from the official exceptions index when it differs (for example, "Tucker Lake"). Keep scope sentences out of `name`; store them in `page_notes` or rule notes instead. The site displays the longest of `name` and `aliases`, so the fuller list label stays visible while the canonical H1 remains the stable id source. For Michigan, `name` is the lake name published by the DNR ArcGIS feature layer and `official_water_id` is the MDNRID (for example, `L26608`).

### Waterbody location metadata

`county` and `region` are optional display and grouping fields on the waterbody meta. They do not change keeper behavior.

| Field | Notes |
| --- | --- |
| `county` | County or counties from the official TPWD Lake Finder page. Multi-county values use a readable list, for example `Hopkins, Rains, and Wood counties`. Leave empty when the official page does not state a county. |
| `region` | TPWD Lake Finder region: `Panhandle Plains`, `Prairies & Lakes`, `Pineywoods`, `Gulf Coast`, `South Texas Plains`, `Hill Country`, or `Big Bend Country`. Leave empty for community lakes, rivers, and other waters not listed in the Lake Finder. |

Region pages are the assignment source; county text is taken from the lake page's Location line. The site groups related waters by county, then region, then water type, and never upgrades a missing region or county by guessing.

### Waterbody map metadata (schema v2)

These optional fields support discovery and map pages. They never change keeper decisions.

| Field | Notes |
| --- | --- |
| `geo` | `center.lat`/`center.lon`, optional `bounds` (`north`, `south`, `east`, `west`), `source_id`, and `verified`. The center must fall inside the bounds, and bounds need `north > south` and `east > west`. |
| `access_points` | Non-empty list of `name`, `kind` (`boat_ramp`, `bank_access`, `pier`, `other`), `lat`, `lon`, optional `url` and `note`, `source_id`, and `verified`. |
| `stocking` | Non-empty list of `species_id`, `year`, optional `size`, `count`, and `note`, `source_id`, and `verified`. |
| `stocking_note` | Optional reader-facing caveat when stocking coverage is incomplete: a missing archived snapshot or TPWD labels omitted because they have no catalog species. The field never adds or changes records. |
| `attractors` | Non-empty list of `name`, `kind` (`brush_pile`, `reef`, `other`), `lat`, `lon`, optional `depth_ft` and `note`, `source_id`, and `verified`. |

Map metadata lives in `data/states/<state>/waterbodies/map.yml`, not inline in the curated waterbody files. The loader merges each overlay entry onto the matching waterbody meta and index entry; an inline `geo`, `access_points`, `stocking`, `stocking_note`, or `attractors` block is rejected. A map entry must provide at least one of the four data blocks and may only reference a waterbody that already exists in the index or a detail file.

Every block carries its own source and verification date so a stale coordinate or stocking record can be re-checked independently. Coordinates are decimal degrees; `depth_ft` is feet. The validator rejects unknown source ids, unknown stocking species, duplicate stocking records for the same species/year/size, stocking years outside 1900..current year, out-of-range coordinates, empty lists, duplicate map points, a center outside its bounds, and points outside the bounds by more than 0.02 degrees.

The top-lakes selection lives in `data/states/<state>/map/top-lakes.yml`. `map:fetch` downloads the TPWD boat-ramp, lake-geometry, habitat-structure, and stocking-history sources into the gitignored `raw/` cache; `map:build` materializes `waterbodies/map.yml`; `map:report` prints per-lake coverage and issues; `map:refresh` runs fetch, build, and report. Points outside a lake's bounds (plus the 0.02-degree tolerance) and duplicate coordinates are dropped and counted as skipped. The TPWD boat-ramp layer publishes no ramp names, so access points are labeled with the TPWAID site identifier. Stocking rows whose TPWD label has no catalog species are omitted rather than guessed; `map:report` reports those lakes as `unmapped-species`, and the build attaches a `stocking_note` so the page can say the history is partial. Lakes whose archived snapshot has no stocking table are reported as `missing` and receive a `stocking_note` saying history is unavailable. Fully covered lakes get no note. The stocking `verified.by` string records the Wayback snapshot date used for the build.

## RegulationSet

A set is one species (or group) x scope x effective window. Units of publication and of the keeper checker are the **variant**, not the set.

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes | Globally unique, stable. Convention: `<state>-<water-or-statewide>-<species>` (for example, `tx-lake-fork-largemouth-bass` or `mi-moon-lake-brook-trout`) |
| `state` | yes | Two-letter code; must exist in `data/states/` |
| `scope` | yes | `statewide` or `waterbody` |
| `waterbody_id` | waterbody only | Must match a waterbody entry and belong to the same state |
| `zone` | no | `key` + `label` for a rule that applies only in a named statewide management zone. Statewide and waterbody sets may both carry zones; keys must be unique per state + species + scope. The keeper asks for a zone instead of guessing. |
| `water_type` | no | Mirrors waterbody meta; mismatch is a warning |
| `species_id` | one of species | Must exist in the species catalog |
| `species_group` | one of group | Used when the source states a group rule (e.g. "all black bass") |
| `covers_species_ids` | no | Extra catalog species covered by a combined rule (e.g. blue catfish under a channel/blue set). Must not repeat `species_id`. |
| `effective.from` / `.to` | yes | ISO `YYYY-MM-DD`, inclusive, `from <= to` |
| `status` | yes | `draft` or `published` |
| `source_id` | yes | Must exist in the source registry |
| `verified.at` / `.by` | published | Required for `published`; `by` records the review method |
| `variants` | yes | At least one |
| `aliases` | no | Alternate names for display/review. Use `covers_species_ids` for rule coverage. |
| `page` | no | Site page hints: slug, aliases, `page_value_score` |

A set must define at least one of `species_id` or `species_group`. A `statewide` set must not have `waterbody_id`; a `waterbody` set must have one.

## RuleVariant

| Field | Notes |
| --- | --- |
| `id` | Unique inside the set. Convention: `<set-id>:default` or `<set-id>:<season>` |
| `conditions.date_window` | `year_round`, `MM-DD..MM-DD`, `MM-DD..MM-last`, or an absolute `YYYY-MM-DD..YYYY-MM-DD` window |
| `conditions.gear` / `.bait` / `.angler_type` | Gear, bait, or angler restrictions. Displayed on rule pages; assessed by the keeper only through `decision_impact`. |
| `conditions.decision_impact` | Optional `advisory` (default) or `blocking`. `blocking` means the condition can change whether harvest is allowed, so the keeper returns “check the source” when a passing fish depends on it. Requires at least one of `gear`, `bait`, `angler_type`, or `note`. |
| `size` | See size semantics below |
| `bag` | See bag semantics below |
| `season` | Free-form type + dates, for display when a date window is not modeled |
| `reporting` | Reporting or retention obligation text |
| `notes` | Source-derived caveats that do not fit a numeric field |
| `evidence` | `field_path` + verbatim `quote` + `locator`; at least one per variant when published |

A variant must carry at least one of `size`, `bag`, `season`, `reporting`, `notes`, or `conditions` (a date window alone counts as a rule field).

### Date windows

- `year_round` matches any date.
- `MM-DD..MM-DD` matches by month and day; the year is ignored.
- `MM-DD..MM-last` is an inclusive window ending on the last day of the end month.
- If the start sorts after the end, the window wraps the year boundary (e.g. `12-01..02-last`).
- `YYYY-MM-DD..YYYY-MM-DD` is an inclusive absolute window. Both dates must be real calendar dates and the start must not be after the end. Use this instead of month/day windows when a season is tied to a computed holiday or a license year, as Minnesota and Michigan do.
- Seasonal rules are modeled as multiple variants on one set, not duplicated sets. The keeper evaluates every variant and uses the ones whose window matches the selected date. A finite window takes precedence over a matching `year_round` variant, so a `year_round` bag of 0 represents the closed or catch-and-release remainder of the year.

### Size semantics

- `min` / `max`: one-sided bounds, inclusive. A fish exactly at the bound is retainable.
- `max_exclusive: true` (requires `max`): the maximum is exclusive, so a fish exactly at `max` must be released. Use for source language such as "less than 48 inches".
- `slot_min` / `slot_max`: a protected slot. By default the **interior** (`slot_min < length < slot_max`) must be released and both boundaries are retainable.
- `slot_min_inclusive: true` / `slot_max_inclusive: true` move that boundary inside the release slot. Minnesota uses this for wording such as “20 to 26 inches in length, inclusive, must be immediately returned”. A flag is only valid when its endpoint is present.
- `min` may coexist with `slot_*` to describe a minimum keep size outside the slot (for example, keep from 14 inches, release 18 through 26, keep one over 26). `max` and `max_exclusive` remain mutually exclusive with `slot_*`.
- `unit` is `in` or `cm`; `note` carries source caveats (e.g. "only one fish 24 in or larger").

### Bag semantics

- `daily`: integer or null. `0` means harvest is closed. `null` means no numeric daily limit is listed.
- `possession`: explicit possession limit when the source states one.
- Michigan publishes a daily possession limit (DPL). Michigan sets store that figure as both `daily` and `possession`, and `state.yml` sets `possession_multiplier: 1` so the site does not double it. Cross-species totals and size sublimits stay in `bag.note`; the keeper evaluates one fish at a time. Species not named by a lake's DPL are not modeled, even when the feature carries a minimum-length field for them.
- `combination_key`: marks limits shared across species (e.g. `black_bass`). Display and review only; the checker does not sum mixed catches.
- `must_retain`: all caught fish in this window must be kept.
- `possession_exception`: permits `possession < daily` when the source explicitly allows it.
- `undetermined: true`: the source does not yield one bag number, for example when the limit depends on a management zone that the record does not select. It requires `note`, forbids `daily` and `possession`, and makes the keeper fail closed instead of returning “keep”.
- `note`: verbatim caveats such as "only 10 may be 20 inches or larger".

When `possession` is omitted, the site derives `daily x state.possession_multiplier` (default multiplier 2). These are display values, not a substitute for a source-stated possession limit.

## Evidence

Every published variant needs evidence:

- `field_path` points at the field the quote supports, using the YAML index path (e.g. `variants[0].size`).
- `quote` is a short verbatim passage from the official page, not a paraphrase.
- `locator` names the page section and element so a reviewer can find the passage again.

## Notices

A notice is a dated overlay for a temporary closure, emergency order, or restriction. Notices do not replace regulation sets; the keeper checks them first and fails closed when one matches the selected water, species, and date.

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes | Unique within the state; convention `tx-notice-<date>-<slug>` |
| `state` | yes | Must match the file's state |
| `kind` | yes | `closure`, `emergency-order`, or `restriction` |
| `title` / `summary` | yes | Short label and a plain-language description |
| `effective.from` | yes | Start date, inclusive |
| `effective.to` | no | End date, inclusive. Omit for an open-ended notice. |
| `effective.announced` | no | Announcement date when it differs from the effective date |
| `scope` | yes | `statewide` or `waterbody` |
| `waterbody_id` | waterbody only | Must exist in the state waterbody index; forbidden on statewide notices |
| `zone_key` | no | Matches one geographic zone; waterbody scope only |
| `species_ids` | no | Limits the notice to listed species. Omit to cover every species. |
| `source_id` | yes | Must exist in the source registry |
| `evidence` | yes | Field path, verbatim quote, and locator |
| `status` | yes | `draft` or `published`; published builds omit drafts |
| `verified` | published | Required for `published` |

Matching rules:

- The date is inclusive of both `effective.from` and `effective.to`.
- A missing `effective.to` keeps the notice active after its start date.
- A `waterbody` notice matches only the selected waterbody; a `statewide` notice matches any waterbody or the statewide check.
- When a zone is selected, a `zone_key` notice matches only that zone. If no zone is selected, the notice still matches so the keeper fails closed rather than skipping it.
- A missing `species_ids` matches every species; otherwise the selected species must be listed.

A matching notice returns “check the source” before the keeper evaluates size, bag, or seasonal windows.

## Validation rules

Errors block `npm run build`. Warnings are reported but do not block.

| Check | Level |
| --- | --- |
| Duplicate set id across files | error |
| Unknown state, source, species, or waterbody | error |
| Waterbody belongs to a different state than the set | error |
| Waterbody `water_type` differs from meta | warning |
| Waterbody missing from the state exceptions index | warning |
| Effective window outside the state window | warning |
| Duplicate variant id within a set | error |
| `possession < daily` without `possession_exception` | error |
| `bag.undetermined` without a `note` or with `daily`/`possession` | error |
| Published variant without evidence | error |
| Draft variant without evidence | warning |
| Published set without `verified` | error |
| Draft set without `verified` | warning |
| Duplicate notice id within a state | error |
| Notice state differs from its file's state | error |
| Notice references an unknown source or species | error |
| Notice `waterbody_id` missing from the state index | error |
| Notice `zone_key` not found on that waterbody | warning |
| Notice effective window outside the state window | warning |
| Published notice without `verified` | error |
| Draft notice without `verified` | warning |
| Unknown id in `state.source_ids` | error |
| Unknown source in waterbody `geo`, `access_points`, or `attractors` | error |
| Unknown source or species in waterbody `stocking` | error |
| Geo center outside bounds, or degenerate bounds | schema error |
| Duplicate `official_water_id` in an index | error |
| Duplicate waterbody name in an index | warning |
| Size mixes `slot_*` with `min`/`max` | schema error |
| `slot_min >= slot_max` or `min >= max` | schema error |
| `max_exclusive` without `max` | schema error |
| Malformed `date_window` or `effective` | schema error |
| Source without `url`/`url_pattern`, or pattern without `{water_id}` | schema error |

## Built JSON

`npm run build` writes deterministic JSON to `dist/data/` (published sets only unless `--include-draft`):

| File | Shape |
| --- | --- |
| `index.json` | `schema_version`, `counts` (states, species, sources, sets, waterbodies), per-state summary (codes, name, agency, effective, counts, published), `files` |
| `states/<code>.json` | `schema_version`, `state`, `species`, `sources`, `statewide` sets, `waterbodies[]` (`waterbody` meta + `sets`), `notices[]` |
| `changelog.json` | `schema_version`, `entries` |

`counts.sets` counts visible regulation sets. Each state's `published` counts published sets across statewide and waterbody files.

The site consumes this JSON only; it never reads YAML or fetches agency pages at runtime.
