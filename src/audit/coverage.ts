import * as cheerio from "cheerio";
import path from "node:path";
import { fetchText } from "../fetch/client";
import { exists, readText, readYamlRaw, writeJson, writeText } from "../io";
import { loadDataset, type Dataset } from "../load";
import { rawStateDir } from "../paths";
import type { RegulationSet, Snapshot, WaterbodyMeta } from "../schema";
import { sha256 } from "../util";
import { cleanText } from "../parse/text";
import { parseWaterbody } from "../parse/waterbody";

export interface CoverageAuditOptions {
  state: string;
  fetchMissing?: boolean;
  refresh?: boolean;
  limit?: number;
  dataDir?: string;
  curated?: boolean;
}

interface RawMeta extends Snapshot {
  content_type?: string;
}

interface HtmlSection {
  heading: string;
  text: string;
  numbers: number[];
  flags: string[];
}

export interface SectionAudit {
  heading: string;
  category: string;
  fingerprint: string;
  numbers: number[];
  baseline_numbers: number[];
  extra_numbers: number[];
  local_flags: string[];
  baseline_like: boolean;
  recognized: boolean;
}

interface SectionTemplate {
  heading: string;
  category: string;
  fingerprint: string;
}

export interface WaterbodyAudit {
  id: string;
  name: string;
  official_water_id: string;
  page_type: "waterbody" | "group";
  snapshot?: Snapshot;
  sections: number;
  rule_sections: number;
  note_sections: number;
  recognized_sections: number;
  unrecognized_headings: string[];
  local_sections: SectionAudit[];
  baseline_like_sections: number;
  no_baseline_sections: string[];
  unique_fingerprints: number;
  section_templates: SectionTemplate[];
  parse_warnings?: string[];
  authored_species?: string[];
  parsed_species?: string[];
  missing_species?: string[];
  extra_species?: string[];
  error?: string;
}

export interface TemplateCluster {
  category: string;
  fingerprint: string;
  count: number;
  headings: string[];
  waterbodies: string[];
}

export interface CoverageAudit {
  state: string;
  generated_at: string;
  summary: {
    mode: "index-only" | "curated";
    index_only: number;
    selected: number;
    audited: number;
    waterbodies: number;
    group_pages: number;
    errors: number;
    sections: number;
    rule_sections: number;
    note_sections: number;
    local_candidate_sections: number;
    baseline_like_sections: number;
    no_baseline_sections: number;
    unrecognized_sections: number;
    unique_templates: number;
    curated_with_warnings: number;
    curated_with_missing_species: number;
  };
  waterbodies: WaterbodyAudit[];
  templates: TemplateCluster[];
  suggested_batch: string[];
}

const KNOWN_CATEGORIES = new Set([
  "black_bass",
  "catfish",
  "crappie",
  "carp",
  "drum",
  "gar",
  "sunfish",
  "trout",
  "white_bass",
  "striped_bass",
  "yellow_bass",
  "walleye",
  "saugeye",
  "paddlefish",
  "shad",
  "gear",
  "catch_release",
  "community",
]);

const BASELINE_CATEGORIES = new Set([
  "black_bass",
  "catfish",
  "crappie",
  "gar",
  "sunfish",
  "trout",
  "white_bass",
  "striped_bass",
  "yellow_bass",
  "walleye",
  "saugeye",
  "paddlefish",
  "shad",
]);

const PRIORITY_WATERBODY_IDS = [
  "tx-belton-bell-county",
  "tx-lewisville",
  "tx-grapevine",
  "tx-lavon",
  "tx-ray-hubbard",
  "tx-joe-pool",
  "tx-waco",
  "tx-lady-bird-lake",
  "tx-canyon",
  "tx-choke-canyon-reservoir",
  "tx-o-h-ivie",
  "tx-palestine",
  "tx-tawakoni",
  "tx-richland-chambers",
  "tx-bob-sandlin",
  "tx-lake-o-the-pines",
  "tx-fayette-county",
  "tx-walter-e-long-reservoir",
  "tx-meredith",
  "tx-hubbard-creek-reservoir",
];

const FLAG_PATTERNS: Array<[string, RegExp]> = [
  ["slot", /\bslot\b/i],
  ["no_min", /\bno minimum\b|\bno length limit\b|\bno size limit\b|\bno limit\b|\bnone\b/i],
  ["possession", /\bpossession\b/i],
  ["reporting", /\breport(?:ed|ing)?\b/i],
  ["retain", /must be retained|must retain|may not be released|may not release/i],
  ["closed", /\bclosed\b|\bprohibited\b|\bno harvest\b/i],
  ["gear", /\bpole and line\b|\barchery\b|\bbow\b|\btrotline\b|\bjugline\b|\byo-yo\b|\bthrow line\b|\bsetline\b|\bgill net\b|\bseine\b/i],
  ["season", /\bfrom\b.*\b(through|to|until)\b|\bduring\b/i],
  ["sublimit", /no more than|only \w+ (?:may|can|bass|fish)|less than \d+|greater than \d+|or greater|or longer/i],
];

function normalizeHeading(value: string): string {
  return cleanText(value)
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/:$/, "")
    .trim();
}

export function sectionCategory(heading: string): string {
  const text = normalizeHeading(heading);
  if (/^note\b/.test(text)) return "note";
  if (/black bass|largemouth|smallmouth|spotted|guadalupe|alabama/.test(text)) {
    return "black_bass";
  }
  if (/catfish/.test(text)) return "catfish";
  if (/crappie/.test(text)) return "crappie";
  if (/carp/.test(text)) return "carp";
  if (/^drum\b/.test(text)) return "drum";
  if (/gar\b/.test(text)) return "gar";
  if (/sunfish/.test(text)) return "sunfish";
  if (/trout/.test(text)) return "trout";
  if (/white bass/.test(text)) return "white_bass";
  if (/yellow bass/.test(text)) return "yellow_bass";
  if (/striped/.test(text)) return "striped_bass";
  if (/walleye/.test(text)) return "walleye";
  if (/saugeye/.test(text)) return "saugeye";
  if (/paddlefish/.test(text)) return "paddlefish";
  if (/shad\b/.test(text)) return "shad";
  if (/gear restriction/.test(text)) return "gear";
  if (/catch and release/.test(text)) return "catch_release";
  if (/^community fishing lake/.test(text)) return "community";
  return "other";
}

export function numericTokens(text: string): number[] {
  const cleaned = text
    .replace(/\b\d{1,2}[-.]\d{3}[-.]\d{4}\b/g, " ")
    .replace(/\(\d{3}\)\s*\d{3}[- ]\d{4}/g, " ")
    .replace(/\b(?:FM|RM|Farm to Market|Highway|Hwy|County Road|CR)\s*(?:Road\s*)?\d+\b/gi, " ")
    .replace(/(?<=\d),(?=\d{3}\b)/g, "");
  const values = cleaned.match(/\d+(?:\.\d+)?/g) ?? [];
  return [...new Set(values.map(Number))].sort((a, b) => a - b);
}

export function detectFlags(text: string): string[] {
  return FLAG_PATTERNS.filter(([, pattern]) => pattern.test(text)).map(([flag]) => flag);
}

export function sectionFingerprint(category: string, numbers: number[], flags: string[]): string {
  return sha256(JSON.stringify({ category, numbers, flags: [...flags].sort() })).slice(0, 12);
}

function extractWaterbodySections(html: string): HtmlSection[] {
  const $ = cheerio.load(html);
  let dl = $("#maincontent dl").first();
  if (!dl.length) dl = $("dl").first();
  const sections: HtmlSection[] = [];

  dl.children("dt").each((_, dt) => {
    const heading = cleanText($(dt).text());
    if (!heading) return;
    const dd = $(dt).next("dd");
    if (!dd.length) return;
    const paragraphs = dd
      .find("p")
      .map((__, p) => cleanText($(p).text()))
      .get()
      .filter(Boolean);
    const text = paragraphs.length ? paragraphs.join(" ") : cleanText(dd.text());
    if (!text) return;
    sections.push({
      heading,
      text,
      numbers: numericTokens(text),
      flags: detectFlags(text),
    });
  });
  return sections;
}

interface BaselineEntry {
  numbers: Set<number>;
  flags: Set<string>;
}

function extractStatewideBaseline(html: string): Map<string, BaselineEntry> {
  const $ = cheerio.load(html);
  const baseline = new Map<string, BaselineEntry>();
  $("div.print-container").each((_, element) => {
    const heading = cleanText($(element).find("h2").first().text());
    if (!heading) return;
    const category = sectionCategory(heading);
    if (!BASELINE_CATEGORIES.has(category)) return;
    const values = $(element)
      .find("dl")
      .first()
      .children("dt")
      .map((__, dt) => cleanText($(dt).next("dd").text()))
      .get()
      .filter(Boolean);
    const text = values.join(" ");
    const existing = baseline.get(category) ?? { numbers: new Set<number>(), flags: new Set<string>() };
    for (const number of numericTokens(text)) existing.numbers.add(number);
    for (const flag of detectFlags(text)) existing.flags.add(flag);
    baseline.set(category, existing);
  });
  return baseline;
}

function readRawSnapshot(
  state: string,
  meta: WaterbodyMeta,
): { body: string; snapshot: Snapshot } | { error: string } {
  const dir = path.join(rawStateDir(state), "waterbodies");
  const htmlPath = path.join(dir, `${meta.official_water_id}.html`);
  const metaPath = path.join(dir, `${meta.official_water_id}.meta.json`);
  if (!exists(htmlPath) || !exists(metaPath)) {
    return { error: "missing raw snapshot; run with --fetch" };
  }

  let rawMeta: RawMeta;
  try {
    rawMeta = readYamlRaw(metaPath) as RawMeta;
  } catch (err) {
    return { error: `invalid snapshot metadata: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (!rawMeta?.url || !rawMeta?.fetched_at || !rawMeta?.sha256) {
    return { error: "invalid snapshot metadata" };
  }

  const body = readText(htmlPath);
  if (sha256(body) !== rawMeta.sha256) {
    return { error: "snapshot hash mismatch; run with --refresh" };
  }
  return {
    body,
    snapshot: {
      url: rawMeta.url,
      fetched_at: rawMeta.fetched_at,
      sha256: rawMeta.sha256,
    },
  };
}

async function fetchRawSnapshot(
  state: string,
  meta: WaterbodyMeta,
): Promise<{ body: string; snapshot: Snapshot }> {
  const result = await fetchText(meta.url);
  const dir = path.join(rawStateDir(state), "waterbodies");
  const htmlPath = path.join(dir, `${meta.official_water_id}.html`);
  const metaPath = path.join(dir, `${meta.official_water_id}.meta.json`);
  writeText(htmlPath, result.body);
  writeJson(metaPath, {
    url: result.url,
    fetched_at: result.fetched_at,
    sha256: result.sha256,
    content_type: result.content_type,
  });
  return {
    body: result.body,
    snapshot: {
      url: result.url,
      fetched_at: result.fetched_at,
      sha256: result.sha256,
    },
  };
}

export function pageType(meta: WaterbodyMeta): "waterbody" | "group" {
  if (/^[a-z]/i.test(meta.official_water_id)) return "group";
  if (/^(state parks|sections of rivers within state parks|southeast texas)$/i.test(meta.name.trim())) {
    return "group";
  }
  return "waterbody";
}

export function auditHtml(
  meta: WaterbodyMeta,
  html: string,
  baseline: Map<string, BaselineEntry>,
): WaterbodyAudit {
  const type = pageType(meta);
  const sections = extractWaterbodySections(html);
  const ruleSections = sections.filter((section) => sectionCategory(section.heading) !== "note");
  const noteSections = sections.length - ruleSections.length;
  const localSections: SectionAudit[] = [];
  const noBaselineSections: string[] = [];
  const unrecognizedHeadings: string[] = [];
  const sectionTemplates: SectionTemplate[] = [];
  let recognized = 0;
  let baselineLike = 0;
  const fingerprints = new Set<string>();

  for (const section of ruleSections) {
    const category = sectionCategory(section.heading);
    const known = KNOWN_CATEGORIES.has(category);
    if (known) recognized += 1;
    else unrecognizedHeadings.push(section.heading);

    const baselineEntry = baseline.get(category);
    const baselineList = baselineEntry
      ? [...baselineEntry.numbers].sort((a, b) => a - b)
      : [];
    const extraNumbers = baselineEntry
      ? section.numbers.filter((number) => !baselineEntry.numbers.has(number))
      : [];
    const localFlags = baselineEntry
      ? section.flags.filter((flag) => !baselineEntry.flags.has(flag))
      : [];
    const hasBaseline = Boolean(baselineEntry);
    const baselineLikeSection =
      hasBaseline && extraNumbers.length === 0 && localFlags.length === 0;
    if (baselineLikeSection) baselineLike += 1;
    if (!hasBaseline && known) noBaselineSections.push(section.heading);

    const fingerprint = sectionFingerprint(category, section.numbers, section.flags);
    fingerprints.add(fingerprint);
    sectionTemplates.push({ heading: section.heading, category, fingerprint });

    if (hasBaseline && !baselineLikeSection) {
      localSections.push({
        heading: section.heading,
        category,
        fingerprint,
        numbers: section.numbers,
        baseline_numbers: baselineList,
        extra_numbers: extraNumbers,
        local_flags: localFlags,
        baseline_like: baselineLikeSection,
        recognized: known,
      });
    }
  }

  return {
    id: meta.id,
    name: meta.name,
    official_water_id: meta.official_water_id,
    page_type: type,
    sections: sections.length,
    rule_sections: ruleSections.length,
    note_sections: noteSections,
    recognized_sections: recognized,
    unrecognized_headings: unrecognizedHeadings,
    local_sections: localSections,
    baseline_like_sections: baselineLike,
    no_baseline_sections: [...new Set(noBaselineSections)],
    unique_fingerprints: fingerprints.size,
    section_templates: sectionTemplates,
  };
}

function buildTemplates(waterbodies: WaterbodyAudit[]): TemplateCluster[] {
  const clusters = new Map<string, TemplateCluster>();
  for (const waterbody of waterbodies) {
    if (waterbody.error) continue;
    for (const section of waterbody.section_templates) {
      const key = `${section.category}|${section.fingerprint}`;
      const cluster = clusters.get(key) ?? {
        category: section.category,
        fingerprint: section.fingerprint,
        count: 0,
        headings: [],
        waterbodies: [],
      };
      cluster.count += 1;
      if (!cluster.headings.includes(section.heading)) cluster.headings.push(section.heading);
      if (!cluster.waterbodies.includes(waterbody.id)) cluster.waterbodies.push(waterbody.id);
      clusters.set(key, cluster);
    }
  }
  return [...clusters.values()].sort(
    (a, b) => b.count - a.count || a.category.localeCompare(b.category),
  );
}

function indexOnlyWaterbodies(ds: Dataset, state: string): WaterbodyMeta[] {
  const index = ds.waterbodyIndex.get(state) ?? [];
  return index.filter((meta) => !ds.waterbodyFiles.has(meta.id));
}

function curatedWaterbodies(ds: Dataset, state: string): WaterbodyMeta[] {
  return [...ds.waterbodyFiles.values()]
    .map((file) => file.waterbody)
    .filter((waterbody) => waterbody.state === state)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function speciesIds(
  sets: Array<Pick<RegulationSet, "species_id" | "covers_species_ids">>,
): string[] {
  return [
    ...new Set(
      sets
        .flatMap((set) => [set.species_id, ...(set.covers_species_ids ?? [])])
        .filter((id): id is string => Boolean(id)),
    ),
  ].sort();
}

export function compareSpecies(
  authored: string[],
  parsed: string[],
): { missing: string[]; extra: string[] } {
  const authoredSet = new Set(authored);
  const parsedSet = new Set(parsed);
  return {
    missing: parsed.filter((id) => !authoredSet.has(id)),
    extra: authored.filter((id) => !parsedSet.has(id)),
  };
}

export async function auditCoverage(options: CoverageAuditOptions): Promise<CoverageAudit> {
  const state = options.state.toUpperCase();
  const ds = loadDataset(options.dataDir);
  const baselineHtml = readText(path.join(rawStateDir(state), "statewide.html"));
  const baseline = extractStatewideBaseline(baselineHtml);
  const mode = options.curated ? "curated" : "index-only";
  const metaList = (
    options.curated ? curatedWaterbodies(ds, state) : indexOnlyWaterbodies(ds, state)
  ).slice(0, options.limit);
  const waterbodies: WaterbodyAudit[] = [];

  console.log(`auditing ${metaList.length} ${mode} ${state} waterbodies`);
  for (const [index, meta] of metaList.entries()) {
    let raw = options.refresh
      ? ({ error: "refresh requested" } as const)
      : readRawSnapshot(state, meta);
    if ("error" in raw && options.fetchMissing) {
      try {
        raw = await fetchRawSnapshot(state, meta);
        console.log(`  fetched ${meta.official_water_id} ${meta.name}`);
      } catch (err) {
        waterbodies.push({
          id: meta.id,
          name: meta.name,
          official_water_id: meta.official_water_id,
          page_type: pageType(meta),
          sections: 0,
          rule_sections: 0,
          note_sections: 0,
          recognized_sections: 0,
          unrecognized_headings: [],
          local_sections: [],
          baseline_like_sections: 0,
          no_baseline_sections: [],
          unique_fingerprints: 0,
          section_templates: [],
          error: err instanceof Error ? err.message : String(err),
        });
        continue;
      }
    }
    if ("error" in raw) {
      waterbodies.push({
        id: meta.id,
        name: meta.name,
        official_water_id: meta.official_water_id,
        page_type: pageType(meta),
        sections: 0,
        rule_sections: 0,
        note_sections: 0,
        recognized_sections: 0,
        unrecognized_headings: [],
        local_sections: [],
        baseline_like_sections: 0,
        no_baseline_sections: [],
        unique_fingerprints: 0,
        section_templates: [],
        error: raw.error,
      });
      continue;
    }

    const audit = auditHtml(meta, raw.body, baseline);
    audit.snapshot = raw.snapshot;
    if (options.curated) {
      const file = ds.waterbodyFiles.get(meta.id);
      const stateInfo = ds.states.get(state);
      if (file && stateInfo) {
        const parsed = parseWaterbody(raw.body, {
          state,
          sourceId: file.sets[0]?.source_id ?? "tx-tpwd-waterbody",
          effective: stateInfo.effective,
          url: meta.url,
          waterbodyId: meta.id,
          officialWaterId: meta.official_water_id,
          verifiedAt: raw.snapshot.fetched_at.slice(0, 10),
          waterbodyName: meta.name,
        });
        const authored = speciesIds(file.sets);
        const parsedIds = speciesIds(parsed.sets);
        const coverage = compareSpecies(authored, parsedIds);
        audit.parse_warnings = parsed.warnings;
        audit.authored_species = authored;
        audit.parsed_species = parsedIds;
        audit.missing_species = coverage.missing;
        audit.extra_species = coverage.extra;
      }
    }
    waterbodies.push(audit);
    if ((index + 1) % 10 === 0) console.log(`  ${index + 1}/${metaList.length}`);
  }

  const templates = buildTemplates(waterbodies);
  const audited = waterbodies.filter((waterbody) => !waterbody.error);
  const suggestedBatch = options.curated
    ? []
    : PRIORITY_WATERBODY_IDS.filter((id) =>
        waterbodies.some((waterbody) => waterbody.id === id && !waterbody.error),
      );

  return {
    state,
    generated_at: new Date().toISOString(),
    summary: {
      mode,
      index_only: indexOnlyWaterbodies(ds, state).length,
      selected: metaList.length,
      audited: audited.length,
      waterbodies: audited.filter((waterbody) => waterbody.page_type === "waterbody").length,
      group_pages: audited.filter((waterbody) => waterbody.page_type === "group").length,
      errors: waterbodies.length - audited.length,
      sections: audited.reduce((sum, waterbody) => sum + waterbody.sections, 0),
      rule_sections: audited.reduce((sum, waterbody) => sum + waterbody.rule_sections, 0),
      note_sections: audited.reduce((sum, waterbody) => sum + waterbody.note_sections, 0),
      local_candidate_sections: audited.reduce(
        (sum, waterbody) => sum + waterbody.local_sections.length,
        0,
      ),
      baseline_like_sections: audited.reduce(
        (sum, waterbody) => sum + waterbody.baseline_like_sections,
        0,
      ),
      no_baseline_sections: audited.reduce(
        (sum, waterbody) => sum + waterbody.no_baseline_sections.length,
        0,
      ),
      unrecognized_sections: audited.reduce(
        (sum, waterbody) => sum + waterbody.unrecognized_headings.length,
        0,
      ),
      unique_templates: new Set(
        audited.flatMap((waterbody) =>
          waterbody.section_templates.map((section) => section.fingerprint),
        ),
      ).size,
      curated_with_warnings: audited.filter(
        (waterbody) => (waterbody.parse_warnings?.length ?? 0) > 0,
      ).length,
      curated_with_missing_species: audited.filter(
        (waterbody) => (waterbody.missing_species?.length ?? 0) > 0,
      ).length,
    },
    waterbodies,
    templates,
    suggested_batch: suggestedBatch,
  };
}

function md(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n+/g, " ");
}

function formatLocalSection(section: SectionAudit): string {
  const details: string[] = [];
  if (section.extra_numbers.length) details.push(`+${section.extra_numbers.join(", ")}`);
  if (section.local_flags.length) details.push(section.local_flags.join("/"));
  return details.length ? `${section.heading} (${details.join("; ")})` : section.heading;
}

export function formatCoverageReport(audit: CoverageAudit): string {
  const curated = audit.summary.mode === "curated";
  const lines: string[] = [
    `# ${audit.state} ${curated ? "curated waterbody" : "coverage"} audit — ${audit.generated_at.slice(0, 10)}`,
    "",
    curated
      ? "Read-only audit of curated waterbodies. It re-parses each raw snapshot, reports parser warnings, and compares the source species sections with the YAML coverage; it does not publish data or quote full agency prose."
      : "Read-only audit of indexed waterbodies that do not have a curated YAML file. It extracts official section headings and numeric/flag fingerprints; it does not publish data or quote full agency prose.",
    "",
    "## Summary",
    "",
    "| Metric | Value |",
    "| --- | ---: |",
    `| ${curated ? "Curated waterbodies" : "Index-only waterbodies"} | ${curated ? audit.summary.selected : audit.summary.index_only} |`,
    `| Pages audited | ${audit.summary.audited} |`,
    `| Standalone waterbodies | ${audit.summary.waterbodies} |`,
    `| Group/special pages | ${audit.summary.group_pages} |`,
    `| Fetch/read errors | ${audit.summary.errors} |`,
    `| Sections | ${audit.summary.sections} |`,
    `| Rule sections | ${audit.summary.rule_sections} |`,
    `| Note sections | ${audit.summary.note_sections} |`,
    ...(curated
      ? [
          `| Waterbodies with parser warnings | ${audit.summary.curated_with_warnings} |`,
          `| Waterbodies missing source species | ${audit.summary.curated_with_missing_species} |`,
        ]
      : []),
    `| Baseline-like sections | ${audit.summary.baseline_like_sections} |`,
    `| Local candidate sections | ${audit.summary.local_candidate_sections} |`,
    `| No-baseline sections | ${audit.summary.no_baseline_sections} |`,
    `| Unrecognized sections | ${audit.summary.unrecognized_sections} |`,
    `| Unique section templates | ${audit.summary.unique_templates} |`,
    "",
  ];

  if (curated) {
    lines.push(
      "## Curated gaps",
      "",
      "Waterbodies where the parser emitted warnings or the YAML does not model a species the source page now lists. An empty table is the publish gate.",
      "",
      "| Waterbody | ID | Parser warnings | Missing species | Extra species |",
      "| --- | --- | ---: | --- | --- |",
    );
    const gaps = audit.waterbodies
      .filter(
        (waterbody) =>
          (waterbody.parse_warnings?.length ?? 0) > 0 ||
          (waterbody.missing_species?.length ?? 0) > 0,
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const waterbody of gaps) {
      lines.push(
        `| ${md(waterbody.name)} | \`${waterbody.id}\` | ${waterbody.parse_warnings?.length ?? 0} | ${md((waterbody.missing_species ?? []).join("; "))} | ${md((waterbody.extra_species ?? []).join("; "))} |`,
      );
    }
    if (gaps.length === 0) lines.push("| — | — | 0 | — | — |");
    lines.push("");
  } else {
    lines.push(
      "## Suggested first batch",
      "",
      "High-traffic standalone waters to review first. Confirm against current traffic/search data before committing to the order.",
      "",
      "| Waterbody | ID | Sections | Local candidates |",
      "| --- | --- | ---: | ---: |",
    );
    for (const id of audit.suggested_batch) {
      const waterbody = audit.waterbodies.find((item) => item.id === id);
      if (!waterbody) continue;
      lines.push(
        `| ${md(waterbody.name)} | \`${waterbody.id}\` | ${waterbody.sections} | ${waterbody.local_sections.length} |`,
      );
    }
  }

  lines.push(
    "",
    "## Waterbody audit",
    "",
    "| Waterbody | ID | Sections | Baseline-like | Local candidates | No baseline | Unrecognized | Notes |",
    "| --- | --- | ---: | ---: | --- | --- | --- | ---: |",
  );

  const standalone = audit.waterbodies
    .filter((waterbody) => waterbody.page_type === "waterbody")
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const waterbody of standalone) {
    const local = waterbody.local_sections.map(formatLocalSection).join("; ");
    lines.push(
      `| ${md(waterbody.name)} | \`${waterbody.id}\` | ${waterbody.sections} | ${waterbody.baseline_like_sections} | ${md(local)} | ${md(waterbody.no_baseline_sections.join("; "))} | ${md(waterbody.unrecognized_headings.join("; "))} | ${waterbody.note_sections} |`,
    );
  }

  const groups = audit.waterbodies.filter((waterbody) => waterbody.page_type === "group");
  if (groups.length) {
    lines.push(
      "",
      "## Group and special pages",
      "",
      "These entries are not single waterbodies and should not be modeled as ordinary lakes.",
      "",
      "| Entry | ID | Sections | Notes |",
      "| --- | --- | ---: | --- |",
    );
    for (const waterbody of groups) {
      lines.push(
        `| ${md(waterbody.name)} | \`${waterbody.id}\` | ${waterbody.sections} | ${md(waterbody.local_sections.map(formatLocalSection).join("; "))} |`,
      );
    }
  }

  const errors = audit.waterbodies.filter((waterbody) => waterbody.error);
  if (errors.length) {
    lines.push(
      "",
      "## Fetch or read errors",
      "",
      "| Waterbody | ID | Error |",
      "| --- | --- | --- |",
    );
    for (const waterbody of errors) {
      lines.push(`| ${md(waterbody.name)} | \`${waterbody.id}\` | ${md(waterbody.error ?? "")} |`);
    }
  }

  lines.push(
    "",
    "## Most common section templates",
    "",
    "| Category | Fingerprint | Pages | Headings |",
    "| --- | --- | ---: | --- |",
  );
  for (const template of audit.templates.slice(0, 25)) {
    lines.push(
      `| ${template.category} | \`${template.fingerprint}\` | ${template.count} | ${md(template.headings.join("; "))} |`,
    );
  }

  lines.push(
    "",
    "## Risks and next actions",
    "",
    curated
      ? "- Treat any parser warning or missing source species as a publish blocker for that waterbody. Re-fetch, fix the parser or YAML, and rerun this audit."
      : "- A partially curated waterbody currently falls back to statewide rules for species it does not cover. Run the curated audit before publishing or refreshing a waterbody file.",
    "- Group/special pages need separate modeling and should not be treated as ordinary lakes.",
    "- Review one template cluster at a time, then apply it to every waterbody with the same fingerprint; keep each page's own evidence quote and snapshot.",
    "- Re-run this audit after a refresh; changed fingerprints or newly unrecognized headings mean the source structure needs review.",
    "",
    "## Command",
    "",
    "```sh",
    curated
      ? "npm run audit:coverage -- --state tx --curated --fetch --report docs/verification/2026-12-04-tx-curated-audit.md"
      : "npm run audit:coverage -- --state tx --fetch --report docs/verification/2026-12-04-tx-coverage-audit.md",
    "```",
    "",
  );

  return lines.join("\n");
}

export function formatCoverageSummary(audit: CoverageAudit): string {
  const curated = audit.summary.mode === "curated";
  const lines = [
    `state: ${audit.state}`,
    `mode: ${audit.summary.mode}`,
    curated
      ? `curated waterbodies: ${audit.summary.selected}`
      : `index-only waterbodies: ${audit.summary.index_only}`,
    `audited: ${audit.summary.audited} (${audit.summary.waterbodies} waterbodies, ${audit.summary.group_pages} group pages)`,
    `errors: ${audit.summary.errors}`,
    `sections: ${audit.summary.sections} (${audit.summary.rule_sections} rule, ${audit.summary.note_sections} note)`,
    ...(curated
      ? [
          `waterbodies with parser warnings: ${audit.summary.curated_with_warnings}`,
          `waterbodies missing source species: ${audit.summary.curated_with_missing_species}`,
        ]
      : []),
    `local candidate sections: ${audit.summary.local_candidate_sections}`,
    `baseline-like sections: ${audit.summary.baseline_like_sections}`,
    `no-baseline sections: ${audit.summary.no_baseline_sections}`,
    `unrecognized sections: ${audit.summary.unrecognized_sections}`,
    `unique section templates: ${audit.summary.unique_templates}`,
  ];
  return lines.join("\n");
}
