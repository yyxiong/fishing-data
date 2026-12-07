import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import type {
  Bag,
  Conditions,
  Effective,
  Evidence,
  PageNote,
  RegulationSet,
  Size,
  SpeciesGroup,
  Variant,
  WaterbodyMeta,
} from "../schema";
import { cleanText } from "./text";
import { slugify } from "../util";

export interface WaterbodyParseContext {
  state: string;
  sourceId: string;
  effective: Effective;
  url: string;
  waterbodyId: string;
  officialWaterId: string;
  verifiedAt: string;
  waterbodyName?: string;
  zone?: ParseZone;
}

export interface ParseWaterbodyResult {
  waterbody: WaterbodyMeta;
  sets: RegulationSet[];
  page_notes: PageNote[];
  warnings: string[];
}

type SectionCategory =
  | "black_bass"
  | "carp"
  | "catfish"
  | "crappie"
  | "drum"
  | "gar"
  | "gear"
  | "note"
  | "shad"
  | "striped_bass"
  | "sunfish"
  | "trout"
  | "walleye"
  | "white_bass"
  | "catch_release"
  | "community"
  | "unknown";

interface Section {
  heading: string;
  category: SectionCategory;
  prose: string;
  locator: string;
  zoneKey?: string;
  zoneLabel?: string;
}

interface ParseZone {
  key?: string;
  label?: string;
}

interface VariantSpec {
  conditions: Conditions;
  size?: Size;
  bag?: Bag;
  reporting?: string;
  notes?: string;
  evidence: Evidence[];
  suffix?: string;
}

interface SetSpec {
  key: string;
  species_id?: string;
  species_group?: SpeciesGroup;
  covers_species_ids?: string[];
  variants: VariantSpec[];
}

interface GeneralSpecies {
  id: string;
  group: SpeciesGroup;
  covers?: string[];
  blackBass?: boolean;
}

const GENERAL_GROUPS: GeneralSpecies[] = [
  { id: "largemouth-bass", group: "black_bass", blackBass: true },
  { id: "smallmouth-bass", group: "black_bass", blackBass: true },
  {
    id: "spotted-bass",
    group: "black_bass",
    covers: ["guadalupe-bass", "alabama-bass"],
    blackBass: true,
  },
  {
    id: "catfish-channel",
    group: "catfish",
    covers: ["catfish-blue", "catfish-flathead"],
  },
  { id: "crappie", group: "crappie" },
  { id: "trout", group: "trout" },
  {
    id: "white-bass",
    group: "temperate_bass",
    covers: ["striped-bass", "hybrid-striped-bass", "yellow-bass"],
  },
  { id: "sunfish", group: "sunfish" },
  { id: "common-carp", group: "other" },
  { id: "red-drum", group: "other" },
  { id: "walleye", group: "walleye" },
  { id: "saugeye", group: "saugeye" },
  { id: "gar-alligator", group: "gar" },
  { id: "shad", group: "shad" },
  { id: "paddlefish", group: "paddlefish" },
];

const EXACT_SPECIES: GeneralSpecies[] = [
  { id: "largemouth-bass", group: "black_bass", blackBass: true },
  { id: "smallmouth-bass", group: "black_bass", blackBass: true },
  { id: "spotted-bass", group: "black_bass", blackBass: true },
  { id: "guadalupe-bass", group: "black_bass", blackBass: true },
  { id: "alabama-bass", group: "black_bass", blackBass: true },
  { id: "striped-bass", group: "temperate_bass" },
  { id: "hybrid-striped-bass", group: "temperate_bass" },
  { id: "white-bass", group: "temperate_bass" },
  { id: "yellow-bass", group: "temperate_bass" },
  { id: "catfish-channel", group: "catfish" },
  { id: "catfish-blue", group: "catfish" },
  { id: "catfish-flathead", group: "catfish" },
  { id: "crappie", group: "crappie" },
  { id: "trout", group: "trout" },
  { id: "walleye", group: "walleye" },
  { id: "saugeye", group: "saugeye" },
  { id: "gar-alligator", group: "gar" },
  { id: "paddlefish", group: "paddlefish" },
  { id: "shad", group: "shad" },
  { id: "common-carp", group: "other" },
  { id: "sunfish", group: "sunfish" },
  { id: "red-drum", group: "other" },
];

const SPECIES_BY_HEADING: Record<string, { id: string; group: SpeciesGroup }> = {
  "largemouth bass": { id: "largemouth-bass", group: "black_bass" },
  "smallmouth bass": { id: "smallmouth-bass", group: "black_bass" },
  "spotted bass": { id: "spotted-bass", group: "black_bass" },
  "channel catfish": { id: "catfish-channel", group: "catfish" },
  "blue catfish": { id: "catfish-blue", group: "catfish" },
  "flathead catfish": { id: "catfish-flathead", group: "catfish" },
  crappie: { id: "crappie", group: "crappie" },
  trout: { id: "trout", group: "trout" },
  sunfish: { id: "sunfish", group: "sunfish" },
  "common carp": { id: "common-carp", group: "other" },
  "red drum": { id: "red-drum", group: "other" },
  walleye: { id: "walleye", group: "walleye" },
  saugeye: { id: "saugeye", group: "saugeye" },
  "alligator gar": { id: "gar-alligator", group: "gar" },
  shad: { id: "shad", group: "shad" },
  paddlefish: { id: "paddlefish", group: "paddlefish" },
};

export function parseWaterbodyComplete(
  html: string,
  ctx: WaterbodyParseContext,
): ParseWaterbodyResult {
  const $ = cheerio.load(html);
  const warnings: string[] = [];
  const pageNotes: PageNote[] = [];
  const sets: RegulationSet[] = [];
  const usedKeys = new Set<string>();

  const headingText = cleanText($("h1").first().text());
  const name =
    ctx.waterbodyName ??
    (cleanText(headingText.replace(/^Fishing Regulations for\s+/i, "")) || ctx.waterbodyId);
  const county = name.match(/\(([^)]*County)\)/i)?.[1];

  let dl = $("#maincontent dl").first();
  if (!dl.length) dl = $("dl").first();

  const sections: Section[] = [];
  dl.children("dt").each((_, dt) => {
    const heading = cleanText($(dt).text());
    if (!heading) return;
    const dds = [];
    let node = $(dt).next();
    while (node.length && !node.is("dt")) {
      if (node.is("dd")) dds.push(node);
      node = node.next();
    }
    const paragraphsOf = (dd: cheerio.Cheerio<AnyNode>): string[] =>
      dd
        .find("p")
        .map((__, p) => cleanText($(p).text()))
        .get()
        .filter(Boolean);
    const labelOf = (dd: cheerio.Cheerio<AnyNode>): string | undefined =>
      cleanText(dd.children("strong").first().text()) || undefined;
    const hasLabels = dds.some((dd) => Boolean(labelOf(dd)));
    // Unlabeled sibling <dd> zones (e.g. separate channel/flathead paragraphs)
    // are one prose block, not distinct zones; only <strong> labels mark zones.
    const groups =
      dds.length > 1 && !hasLabels
        ? [{ dds, label: undefined as string | undefined }]
        : dds.map((dd) => ({ dds: [dd], label: labelOf(dd) }));
    // A general rule plus one labeled May closure is a date split, not
    // geographic zones; keep the label for the note but drop the zone key.
    const dateSplitGar =
      sectionCategory(heading) === "gar" &&
      groups.length === 2 &&
      groups.filter((group) => group.label).length === 1 &&
      groups.some((group) =>
        group.dds.some((dd) =>
          /During May, no person shall take alligator gar/i.test(cleanText(dd.text())),
        ),
      );
    groups.forEach((group, index) => {
      const paragraphs = group.dds.flatMap(paragraphsOf);
      const prose = paragraphs.length
        ? paragraphs.join(" ")
        : group.dds.map((dd) => cleanText(dd.text())).filter(Boolean).join(" ");
      if (!prose) return;
      const zoneLabel = group.label;
      const zoned = groups.length > 1;
      const headingLabel = heading.replace(/:$/, "");
      sections.push({
        heading,
        category: sectionCategory(heading),
        prose,
        locator: `${name} > ${headingLabel}${zoneLabel ? ` > ${zoneLabel}` : ""} > dd`,
        ...(zoneLabel ? { zoneLabel } : {}),
        ...(zoned && !dateSplitGar ? { zoneKey: `zone-${index + 1}` } : {}),
      });
    });
  });

  const infoNotes: Array<{ text: string; locator: string; label?: string }> = [];
  let gearText: string | undefined;
  let gearQuote: string | undefined;
  let gearLocator: string | undefined;
  let generalRule: "black_bass_min14" | "all_species_bag5" | undefined;
  let generalNote: Section | undefined;

  for (const section of sections) {
    if (section.category === "gear") {
      gearQuote = section.prose;
      gearText = section.zoneLabel ? `${section.zoneLabel}: ${section.prose}` : section.prose;
      gearLocator = section.locator;
      pageNotes.push({ heading: section.heading, category: "gear", text: gearText });
      continue;
    }
    if (section.category === "note") {
      const noteText = section.zoneLabel
        ? `${section.zoneLabel}: ${section.prose}`
        : section.prose;
      if (/Daily bag limit = 5 \(all species combined\)/i.test(section.prose)) {
        generalRule = "black_bass_min14";
        generalNote = section;
        pageNotes.push({
          heading: section.heading,
          category: "general_bag",
          text: noteText,
        });
      } else if (/Daily bag limit of 5 fish \(all species combined/i.test(section.prose)) {
        generalRule = "all_species_bag5";
        generalNote = section;
        pageNotes.push({
          heading: section.heading,
          category: "general_bag",
          text: noteText,
        });
      } else {
        infoNotes.push({
          text: section.prose,
          locator: section.locator,
          ...(section.zoneLabel ? { label: section.zoneLabel } : {}),
        });
        pageNotes.push({
          heading: section.heading,
          category: "informational",
          text: noteText,
        });
      }
      continue;
    }
    if (section.category === "community") {
      pageNotes.push({ heading: section.heading, category: "group", text: section.prose });
    }
  }

  const catchRelease = { ids: new Set<string>(), groups: new Set<string>() };

  for (const section of sections) {
    const sectionCtx =
      section.zoneKey || section.zoneLabel
        ? {
            ...ctx,
            zone: {
              ...(section.zoneKey ? { key: section.zoneKey } : {}),
              ...(section.zoneLabel ? { label: section.zoneLabel } : {}),
            },
          }
        : ctx;
    switch (section.category) {
      case "black_bass":
        parseBlackBass(section, sectionCtx, sets, usedKeys, warnings, catchRelease);
        break;
      case "carp":
        parseCarp(section, sectionCtx, sets, usedKeys);
        break;
      case "catfish":
        parseCatfish(section, sectionCtx, sets, usedKeys, warnings);
        break;
      case "crappie":
        parseCrappie(section, sectionCtx, sets, usedKeys, warnings);
        break;
      case "drum":
        parseDrum(section, sectionCtx, sets, usedKeys);
        break;
      case "gar":
        parseGar(section, sectionCtx, sets, usedKeys, warnings);
        break;
      case "shad":
        parseShad(section, sectionCtx, sets, usedKeys);
        break;
      case "striped_bass":
        parseStripedBass(section, sectionCtx, sets, usedKeys);
        break;
      case "sunfish":
        parseNoLimitSection(section, sectionCtx, sets, usedKeys, "sunfish", "sunfish");
        break;
      case "trout":
        parseTrout(section, sectionCtx, sets, usedKeys);
        break;
      case "walleye":
        parseWalleye(section, sectionCtx, sets, usedKeys);
        break;
      case "white_bass":
        parseWhiteBass(section, sectionCtx, sets, usedKeys);
        break;
      case "catch_release":
        parseCatchRelease(section, sectionCtx, sets, usedKeys, catchRelease);
        break;
      case "unknown":
        warnings.push(`${name} > ${section.heading}: unrecognized section; no draft set emitted`);
        pageNotes.push({
          heading: section.heading,
          category: "unrecognized",
          text: section.prose,
        });
        break;
      default:
        break;
    }
  }

  if (generalRule && generalNote) {
    if (generalRule === "black_bass_min14") {
      addGeneralBagBlackBassMin(generalNote, ctx, sets, usedKeys);
    } else {
      addGeneralBagAllSpecies(generalNote, ctx, sets, usedKeys, catchRelease);
    }
  }

  for (const set of sets) {
    attachCommon(set, gearText, gearQuote, gearLocator, infoNotes);
  }

  if (sets.length === 0) {
    warnings.push(`${name}: no harvest regulation sets found on this page`);
  }

  const waterbody: WaterbodyMeta = {
    id: ctx.waterbodyId,
    state: ctx.state,
    name,
    official_water_id: ctx.officialWaterId,
    type: "unknown",
    url: ctx.url,
    ...(county ? { county } : {}),
  };

  return { waterbody, sets, page_notes: pageNotes, warnings };
}

function sectionCategory(heading: string): SectionCategory {
  const value = heading.toLowerCase().replace(/:$/, "").trim();
  if (value === "black bass") return "black_bass";
  if (value === "carp") return "carp";
  if (value === "catfish") return "catfish";
  if (value === "crappie") return "crappie";
  if (value === "drum") return "drum";
  if (value === "gar") return "gar";
  if (value === "gear restrictions") return "gear";
  if (value === "note") return "note";
  if (value === "shad") return "shad";
  if (value.startsWith("striped bass")) return "striped_bass";
  if (value === "sunfish") return "sunfish";
  if (value === "trout") return "trout";
  if (value === "walleye and saugeye") return "walleye";
  if (value === "white bass") return "white_bass";
  if (value === "catch and release") return "catch_release";
  if (value === "community fishing lake") return "community";
  return "unknown";
}

function pushSet(
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  warnings: string[],
  spec: SetSpec,
): void {
  const key = ctx.zone?.key ? `${spec.key}__${ctx.zone.key}` : spec.key;
  if (usedKeys.has(key)) {
    warnings.push(
      `${ctx.waterbodyId} > ${key}: duplicate set key; skipped`,
    );
    return;
  }
  usedKeys.add(key);
  const setId = `${ctx.waterbodyId}-${slugify(key)}`;
  const variants: Variant[] = spec.variants.map((variant, index) => {
    const zoneNote =
      ctx.zone?.label && !variant.conditions.note ? ctx.zone.label : undefined;
    return {
      id: `${setId}:${variant.suffix ?? (index === 0 ? "default" : `variant-${index + 1}`)}`,
      conditions: zoneNote
        ? { ...variant.conditions, note: zoneNote }
        : variant.conditions,
      ...(variant.size ? { size: variant.size } : {}),
      ...(variant.bag ? { bag: variant.bag } : {}),
      ...(variant.reporting ? { reporting: variant.reporting } : {}),
      ...(variant.notes ? { notes: variant.notes } : {}),
      evidence: variant.evidence,
    };
  });
  sets.push({
    id: setId,
    ...(spec.species_id ? { species_id: spec.species_id } : {}),
    ...(spec.species_group ? { species_group: spec.species_group } : {}),
    ...(spec.covers_species_ids?.length
      ? { covers_species_ids: spec.covers_species_ids }
      : {}),
    ...(ctx.zone?.key && ctx.zone.label
      ? { zone: { key: ctx.zone.key, label: ctx.zone.label } }
      : {}),
    state: ctx.state,
    scope: "waterbody",
    waterbody_id: ctx.waterbodyId,
    source_id: ctx.sourceId,
    effective: { ...ctx.effective },
    variants,
    status: "draft",
    verified: { at: ctx.verifiedAt, by: "auto-extract" },
  });
}

function sentenceWith(prose: string, pattern: RegExp): string | undefined {
  const text = prose.replace(/\s+/g, " ").trim();
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z(])/);
  return sentences.find((sentence) => pattern.test(sentence))?.trim();
}

function numberMatch(text: string, pattern: RegExp): number | undefined {
  const match = text.match(pattern);
  return match ? Number(match[1].replace(/,/g, "")) : undefined;
}

function textMatch(text: string, pattern: RegExp): string | undefined {
  return text.match(pattern)?.[0]?.trim();
}

function evidenceOf(
  field_path: string,
  quote: string | undefined,
  locator: string,
): Evidence[] {
  return quote ? [{ field_path, quote, locator }] : [];
}

function dedupeEvidence(evidence: Evidence[]): Evidence[] {
  const seen = new Set<string>();
  return evidence.filter((item) => {
    const key = `${item.field_path}\u0000${item.quote}\u0000${item.locator}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function yearRound(): Conditions {
  return { date_window: "year_round" };
}

function sizeMin(min: number | null): Size {
  return { min, unit: "in" };
}

function baseBag(daily: number | null, extra: Partial<Bag> = {}): Bag {
  return { daily, ...extra };
}

function parseBlackBass(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  warnings: string[],
  catchRelease: { ids: Set<string>; groups: Set<string> },
): void {
  const prose = section.prose;
  const locator = section.locator;

  if (/catch and release only for all species of black bass/i.test(prose)) {
    catchRelease.groups.add("black_bass");
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "black-bass",
      species_group: "black_bass",
      variants: [
        {
          conditions: yearRound(),
          bag: baseBag(0, { note: "Catch and release only." }),
          evidence: evidenceOf("variants[0].bag.daily", prose, locator),
        },
      ],
    });
    return;
  }

  if (/catch and release only for largemouth bass/i.test(prose)) {
    catchRelease.ids.add("largemouth-bass");
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "largemouth-bass",
      species_id: "largemouth-bass",
      species_group: "black_bass",
      variants: [
        {
          conditions: yearRound(),
          bag: baseBag(0, { note: "Catch and release only." }),
          evidence: evidenceOf("variants[0].bag.daily", prose, locator),
        },
      ],
    });
    return;
  }

  const daily = numberMatch(
    prose,
    /daily bag(?: limit)? for all black bass species is (\d+)(?: bass)? in any combination/i,
  ) ?? numberMatch(prose, /daily bag for all black bass species is (\d+)(?: bass)? in any combination/i);
  const possession = numberMatch(prose, /possession limit = (\d+)/i);
  if (daily === undefined) {
    warnings.push(`${ctx.waterbodyId} > ${section.heading}: no black bass daily bag parsed`);
  }
  const blackBassNotes: string[] = [];
  const largemouthNotes: string[] = [];
  if (/only one bass \d+ inches or greater/i.test(prose)) {
    const sentence = sentenceWith(prose, /only one bass \d+ inches or greater/i);
    if (sentence) blackBassNotes.push(sentence);
  }
  if (/only one largemouth bass \d+ inches or greater/i.test(prose)) {
    const sentence = sentenceWith(prose, /only one largemouth bass \d+ inches or greater/i);
    if (sentence) largemouthNotes.push(sentence);
  }
  if (/only two largemouth bass less than \d+ inches/i.test(prose)) {
    const sentence = sentenceWith(prose, /only two largemouth bass less than/i);
    if (sentence) largemouthNotes.push(sentence);
  }
  if (/no more than \d+ may be largemouth bass \d+ inches or longer/i.test(prose)) {
    const sentence = sentenceWith(prose, /no more than \d+ may be largemouth bass/i);
    if (sentence) largemouthNotes.push(sentence);
  }
  const blackBassBagNote = blackBassNotes.length ? blackBassNotes.join(" ") : undefined;
  const largemouthBagNote = [...blackBassNotes, ...largemouthNotes].join(" ") || undefined;
  const bagQuote =
    sentenceWith(prose, /daily bag(?: limit)? (?:for all black bass species )?is \d+/i) ??
    sentenceWith(prose, /daily bag for all black bass species/i);

  const slot = prose.match(
    /For largemouth bass, length limit is a (\d+)\s*[–-]\s*(\d+)["”] slot/i,
  );
  const largemouthMax = numberMatch(
    prose,
    /For largemouth bass, only those (\d+) inches in length or less may be retained/i,
  );
  const largemouthMinOnly = numberMatch(
    prose,
    /For largemouth bass, minimum length(?: limit)? (?:=|is) (\d+) inches/i,
  );
  const combinedMin = numberMatch(
    prose,
    /For largemouth and smallmouth bass, minimum length(?: limit)? (?:=|is) (\d+) inches/i,
  );
  const smallmouthMin =
    combinedMin ??
    numberMatch(
      prose,
      /For smallmouth bass(?: \(if present\))?,? minimum length(?: limit)? (?:=|is) (\d+) inches/i,
    );
  const noMinSpottedWithGroup =
    /No minimum length limit (?:for|on) Alabama, Guadalupe, and spotted bass/i.test(prose);
  const noMinSpottedOnly =
    /No minimum length limit (?:for|on) spotted bass/i.test(prose) && !noMinSpottedWithGroup;
  const onlyTwoUnder18 = /only two largemouth bass less than \d+ inches/i.test(prose);

  let largemouthSize: Size | undefined;
  let largemouthSizeQuote: string | undefined;
  if (slot) {
    largemouthSize = {
      slot_min: Number(slot[1]),
      slot_max: Number(slot[2]),
      unit: "in",
    };
    largemouthSizeQuote = sentenceWith(prose, /For largemouth bass, length limit is a/i);
  } else if (largemouthMax !== undefined) {
    largemouthSize = { max: largemouthMax, unit: "in" };
    largemouthSizeQuote = sentenceWith(prose, /only those \d+ inches in length or less/i);
  } else if (largemouthMinOnly !== undefined) {
    largemouthSize = sizeMin(largemouthMinOnly);
    largemouthSizeQuote = sentenceWith(prose, /For largemouth bass, minimum length limit/i);
  } else if (onlyTwoUnder18) {
    largemouthSize = sizeMin(null);
    largemouthSizeQuote = sentenceWith(prose, /there is no minimum length limit, only two/i);
  } else if (combinedMin !== undefined) {
    largemouthSize = sizeMin(combinedMin);
    largemouthSizeQuote = sentenceWith(
      prose,
      /For largemouth and smallmouth bass, minimum length limit/i,
    );
  } else {
    largemouthSize = sizeMin(null);
    largemouthSizeQuote = sentenceWith(prose, /no minimum length limit on largemouth/i);
  }

  if (/largemouth/i.test(prose) || slot || largemouthMax !== undefined) {
    const shareLunkerNote = sentenceWith(prose, /ShareLunker/i);
    const handlingNote = sentenceWith(
      prose,
      /Bass \d+ inches or greater in length may be temporarily retained/i,
    );
    const notes = [handlingNote, shareLunkerNote].filter(Boolean).join(" ") || undefined;
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "largemouth-bass",
      species_id: "largemouth-bass",
      species_group: "black_bass",
      variants: [
        {
          conditions: yearRound(),
          size: largemouthSize,
          bag: baseBag(daily ?? null, {
            combination_key: "black_bass",
            ...(possession !== undefined ? { possession } : {}),
            ...(largemouthBagNote ? { note: largemouthBagNote } : {}),
          }),
          ...(notes ? { notes } : {}),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].size", largemouthSizeQuote, locator),
            ...evidenceOf("variants[0].bag.daily", bagQuote, locator),
            ...(largemouthBagNote
              ? evidenceOf("variants[0].bag.note", largemouthBagNote, locator)
              : []),
            ...(handlingNote
              ? evidenceOf("variants[0].notes", handlingNote, locator)
              : []),
            ...(shareLunkerNote
              ? evidenceOf("variants[0].notes", shareLunkerNote, locator)
              : []),
          ]),
        },
      ],
    });
  }

  if (smallmouthMin !== undefined) {
    const quote =
      sentenceWith(prose, /For largemouth and smallmouth bass, minimum length limit/i) ??
      sentenceWith(prose, /For smallmouth bass/i);
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "smallmouth-bass",
      species_id: "smallmouth-bass",
      species_group: "black_bass",
      variants: [
        {
          conditions: yearRound(),
          size: sizeMin(smallmouthMin),
          bag: baseBag(daily ?? null, {
            combination_key: "black_bass",
            ...(possession !== undefined ? { possession } : {}),
            ...(blackBassBagNote ? { note: blackBassBagNote } : {}),
          }),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].size", quote, locator),
            ...evidenceOf("variants[0].bag.daily", bagQuote, locator),
          ]),
        },
      ],
    });
  }

  if (noMinSpottedWithGroup || noMinSpottedOnly) {
    const quote = sentenceWith(prose, /No minimum length limit (?:for|on).*spotted bass/i);
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "spotted-bass",
      species_id: "spotted-bass",
      species_group: "black_bass",
      ...(noMinSpottedWithGroup
        ? { covers_species_ids: ["guadalupe-bass", "alabama-bass"] }
        : {}),
      variants: [
        {
          conditions: yearRound(),
          size: sizeMin(null),
          bag: baseBag(daily ?? null, {
            combination_key: "black_bass",
            ...(possession !== undefined ? { possession } : {}),
            ...(blackBassBagNote ? { note: blackBassBagNote } : {}),
          }),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].size", quote, locator),
            ...evidenceOf("variants[0].bag.daily", bagQuote, locator),
          ]),
        },
      ],
    });
  }
}

function parseCatfish(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  warnings: string[],
): void {
  const prose = section.prose;
  const locator = section.locator;
  const flatheadIndex = prose.search(/For flathead catfish/i);
  const channelText = flatheadIndex >= 0 ? prose.slice(0, flatheadIndex) : prose;
  const flatheadText = flatheadIndex >= 0 ? prose.slice(flatheadIndex) : "";
  const channelEligible = /(?:blue|channel)/i.test(channelText) && /catfish/i.test(channelText);

  const channelMin = /no minimum length/i.test(channelText)
    ? null
    : numberMatch(
        channelText,
        /minimum length(?: limit)?\s*(?:=|is)\s*(\d+) inches/i,
      ) ?? null;
  const channelDaily =
    numberMatch(channelText, /daily bag(?: and possession)? limit\s*=\s*(\d+)/i) ??
    numberMatch(channelText, /combined daily bag limit\s*=\s*(\d+)/i) ??
    numberMatch(channelText, /(\d+)\s*\(in any combination/i);
  const channelPossession = /daily bag and possession limit =/i.test(channelText)
    ? channelDaily
    : undefined;
  const channelNote = catfishSubNote(channelText);

  if (channelEligible && channelDaily === undefined) {
    warnings.push(`${ctx.waterbodyId} > ${section.heading}: no channel/blue catfish bag parsed`);
  }

  const channelSizeQuote =
    sentenceWith(channelText, /no minimum length/i) ??
    sentenceWith(channelText, /minimum length(?: limit)? = \d+ inches/i) ??
    sentenceWith(channelText, /For (?:channel and blue|blue and channel) catfish/i);
  const channelBagQuote =
    sentenceWith(channelText, /daily bag(?: and possession)? limit = \d+/i) ??
    sentenceWith(channelText, /combined daily bag limit = \d+/i) ??
    sentenceWith(channelText, /\d+\s*\(in any combination/i) ??
    channelSizeQuote;

  if (channelEligible) {
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "catfish-channel",
      species_id: "catfish-channel",
      species_group: "catfish",
      covers_species_ids: ["catfish-blue"],
      variants: [
        {
          conditions: yearRound(),
          size: sizeMin(channelMin),
          bag: baseBag(channelDaily ?? null, {
            combination_key: "channel_catfish",
            ...(channelPossession !== undefined ? { possession: channelPossession } : {}),
            ...(channelNote ? { note: channelNote } : {}),
          }),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].size", channelSizeQuote, locator),
            ...evidenceOf("variants[0].bag.daily", channelBagQuote, locator),
            ...(channelNote ? evidenceOf("variants[0].bag.note", channelNote, locator) : []),
          ]),
        },
      ],
    });
  }

  if (flatheadText) {
    const flatheadMin = /no minimum length/i.test(flatheadText)
      ? null
      : numberMatch(
          flatheadText,
          /minimum length(?: limit)?\s*(?:=|is)\s*(\d+) inches/i,
        ) ?? null;
    const flatheadDaily = numberMatch(
      flatheadText,
      /daily bag(?: and possession)? limit\s*=\s*(\d+)/i,
    ) ?? numberMatch(flatheadText, /daily bag\s*(?:=|is)\s*(\d+)/i);
    const flatheadPossession = /daily bag and possession limit/i.test(flatheadText)
      ? flatheadDaily
      : undefined;
    const quote = sentenceWith(flatheadText, /For flathead catfish/i) ?? flatheadText;
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "catfish-flathead",
      species_id: "catfish-flathead",
      species_group: "catfish",
      variants: [
        {
          conditions: yearRound(),
          size: sizeMin(flatheadMin),
          bag: baseBag(flatheadDaily ?? null, {
            ...(flatheadPossession !== undefined
              ? { possession: flatheadPossession }
              : {}),
          }),
          evidence: evidenceOf("variants[0]", quote, locator),
        },
      ],
    });
  }
}

function catfishSubNote(text: string): string | undefined {
  const only = sentenceWith(text, /only \d+ can be \d+ inches or greater/i);
  if (only) return only;
  const blue = sentenceWith(text, /Only 1 blue catfish \d+ inches or greater/i);
  if (blue) return blue;
  const thirty = sentenceWith(text, /no more than \d+ (?:fish )?\d+ inches or greater/i);
  if (thirty) return thirty;
  const fiveThirty = sentenceWith(text, /of which no more than \d+ may be \d+ inches or greater/i);
  if (fiveThirty) return fiveThirty;
  const ofWhichOnly = sentenceWith(text, /of which only \d+ fish can be \d+ inches or greater/i);
  if (ofWhichOnly) return ofWhichOnly;
  return undefined;
}

function parseCrappie(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  warnings: string[],
): void {
  const prose = section.prose;
  const locator = section.locator;
  const daily =
    numberMatch(prose, /daily bag limit = (\d+)/i) ??
    numberMatch(prose, /daily bag = (\d+)/i) ??
    numberMatch(prose, /year-round daily bag limit is (\d+)/i);
  const possession = numberMatch(prose, /possession limit = (\d+)/i);
  if (daily === undefined) {
    warnings.push(`${ctx.waterbodyId} > ${section.heading}: no crappie daily bag parsed`);
  }

  if (/December 1 through the last day of February/i.test(prose)) {
    const winterQuote = sentenceWith(prose, /December 1 through the last day of February/i);
    const springQuote = sentenceWith(prose, /From March through November/i);
    const bagQuote = sentenceWith(prose, /Year-round daily bag limit is \d+/i);
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "crappie",
      species_id: "crappie",
      species_group: "crappie",
      variants: [
        {
          suffix: "dec-feb",
          conditions: { date_window: "12-01..02-last" },
          size: sizeMin(null),
          bag: baseBag(daily ?? null, {
            combination_key: "crappie",
            must_retain: true,
            ...(possession !== undefined ? { possession } : {}),
          }),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].size", winterQuote, locator),
            ...evidenceOf("variants[0].bag.daily", bagQuote ?? winterQuote, locator),
          ]),
        },
        {
          suffix: "mar-nov",
          conditions: { date_window: "03-01..11-last" },
          size: sizeMin(10),
          bag: baseBag(daily ?? null, {
            combination_key: "crappie",
            ...(possession !== undefined ? { possession } : {}),
          }),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[1].size", springQuote, locator),
            ...evidenceOf("variants[1].bag.daily", bagQuote ?? springQuote, locator),
          ]),
        },
      ],
    });
    return;
  }

  const min = /no MLL/i.test(prose)
    ? null
    : numberMatch(prose, /minimum length limit = (\d+) inches/i) ??
      numberMatch(prose, /minimum length is (\d+) inches/i) ??
      null;
  const sizeQuote =
    sentenceWith(prose, /minimum length limit = \d+ inches/i) ??
    sentenceWith(prose, /minimum length is \d+ inches/i) ??
    sentenceWith(prose, /no MLL/i) ??
    sentenceWith(prose, /For .*crappie/i);
  const bagQuote =
    sentenceWith(prose, /daily bag limit = \d+/i) ??
    sentenceWith(prose, /daily bag = \d+/i) ??
    sizeQuote;
  pushSet(ctx, sets, usedKeys, warnings, {
    key: "crappie",
    species_id: "crappie",
    species_group: "crappie",
    variants: [
      {
        conditions: yearRound(),
        size: sizeMin(min),
        bag: baseBag(daily ?? null, {
          combination_key: "crappie",
          ...(possession !== undefined ? { possession } : {}),
        }),
        evidence: dedupeEvidence([
          ...evidenceOf("variants[0].size", sizeQuote, locator),
          ...evidenceOf("variants[0].bag.daily", bagQuote, locator),
        ]),
      },
    ],
  });
}

function parseGar(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  warnings: string[],
): void {
  const prose = section.prose;
  const locator = section.locator;

  if (/During May, no person shall take alligator gar/i.test(prose)) {
    const quote = sentenceWith(prose, /During May, no person shall take alligator gar/i);
    pushSet(ctx, sets, usedKeys, warnings, {
      key: "gar-alligator-may-closure",
      species_id: "gar-alligator",
      species_group: "gar",
      variants: [
        {
          suffix: "may",
          conditions: { date_window: "05-01..05-last" },
          bag: baseBag(0, { note: "Alligator gar harvest and possession prohibited during May." }),
          notes: quote,
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].bag.daily", quote, locator),
            ...evidenceOf("variants[0].notes", quote, locator),
          ]),
        },
      ],
    });
    return;
  }

  const daily = numberMatch(prose, /daily bag limit (?:is|=) (\d+)/i);
  const possession = numberMatch(prose, /possession limit = ([\d,]+)/i);
  const reportingNotRequired = sentenceWith(
    prose,
    /reporting of alligator gar harvested is not required/i,
  );
  const reporting =
    !reportingNotRequired && /Mandatory Harvest Reporting/i.test(prose)
      ? sentenceWith(prose, /Mandatory Harvest Reporting/i)
      : undefined;
  const closure = sentenceWith(prose, /Certain areas may be temporarily closed/i);
  const archery = sentenceWith(prose, /Between one half-hour after sunset/i);
  const maxExclusive = numberMatch(
    prose,
    /Only alligator gar less than (\d+) inches in length may be retained/i,
  );
  const bagQuote =
    sentenceWith(prose, /daily bag limit (?:is|=) \d+/i) ??
    sentenceWith(prose, /Only alligator gar less than \d+ inches/i);
  if (daily === undefined && maxExclusive === undefined) {
    warnings.push(`${ctx.waterbodyId} > ${section.heading}: no alligator gar bag or size parsed`);
  }

  const notes = [reportingNotRequired, closure, archery].filter(Boolean).join(" ");
  pushSet(ctx, sets, usedKeys, warnings, {
    key: "gar-alligator",
    species_id: "gar-alligator",
    species_group: "gar",
    variants: [
      {
        conditions: yearRound(),
        size:
          maxExclusive !== undefined
            ? { max: maxExclusive, max_exclusive: true, unit: "in" }
            : sizeMin(null),
        bag: baseBag(daily ?? null, {
          ...(possession !== undefined ? { possession } : {}),
        }),
        ...(reporting ? { reporting } : {}),
        ...(notes ? { notes } : {}),
        evidence: dedupeEvidence([
          ...evidenceOf("variants[0].bag.daily", bagQuote, locator),
          ...(maxExclusive !== undefined
            ? evidenceOf(
                "variants[0].size",
                sentenceWith(prose, /Only alligator gar less than \d+ inches/i),
                locator,
              )
            : []),
          ...(reporting ? evidenceOf("variants[0].reporting", reporting, locator) : []),
          ...(reportingNotRequired
            ? evidenceOf("variants[0].notes", reportingNotRequired, locator)
            : []),
          ...(closure ? evidenceOf("variants[0].notes", closure, locator) : []),
          ...(archery ? evidenceOf("variants[0].notes", archery, locator) : []),
        ]),
      },
    ],
  });
}

function parseShad(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const prose = section.prose;
  const daily = numberMatch(prose, /daily bag limit[^=]*= ([\d,]+)/i);
  const possession = numberMatch(prose, /possession limit = ([\d,]+)/i);
  pushSet(ctx, sets, usedKeys, [], {
    key: "shad",
    species_id: "shad",
    species_group: "shad",
    variants: [
      {
        conditions: yearRound(),
        size: sizeMin(null),
        bag: baseBag(parseLooseNumber(daily), {
          combination_key: "shad",
          ...(possession !== undefined ? { possession: parseLooseNumber(possession) } : {}),
        }),
        evidence: evidenceOf("variants[0]", prose, section.locator),
      },
    ],
  });
}

function parseDrum(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const prose = section.prose;
  const min = numberMatch(prose, /minimum length = (\d+) inches/i);
  const daily = numberMatch(prose, /daily bag = (\d+)/i);
  pushSet(ctx, sets, usedKeys, [], {
    key: "red-drum",
    species_id: "red-drum",
    species_group: "other",
    variants: [
      {
        conditions: yearRound(),
        size: sizeMin(min ?? null),
        bag: baseBag(daily ?? null),
        evidence: evidenceOf("variants[0]", prose, section.locator),
      },
    ],
  });
}

function parseStripedBass(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const prose = section.prose;
  const locator = section.locator;
  const boundary = /from the Lake Livingston dam downstream/i.test(prose);
  const min = /no MLL/i.test(prose)
    ? null
    : numberMatch(prose, /minimum length limit = (\d+) inches/i) ??
      numberMatch(prose, /MLL = (\d+) inches/i) ??
      null;
  const daily =
    numberMatch(prose, /daily bag limit = (\d+)/i) ??
    numberMatch(prose, /daily bag = (\d+)/i);
  const possession = numberMatch(prose, /possession limit = (\d+)/i);
  const note =
    sentenceWith(prose, /only 2 (?:striped|striped or hybrid striped) bass, \d+ inches or greater/i) ??
    sentenceWith(prose, /only 2 striped bass, \d+ inches or greater/i);
  const culling = sentenceWith(prose, /Culling of striped bass/i);
  const sizeQuote =
    sentenceWith(prose, /minimum length limit = \d+ inches/i) ??
    sentenceWith(prose, /MLL = \d+ inches/i) ??
    sentenceWith(prose, /no MLL/i) ??
    prose;
  const bagQuote =
    sentenceWith(prose, /daily bag(?: limit)? = \d+/i) ?? sizeQuote;
  const conditions: Conditions = yearRound();
  if (boundary) {
    conditions.note =
      "Only applies from the Lake Livingston dam downstream to the FM 3278 bridge.";
  }
  pushSet(ctx, sets, usedKeys, [], {
    key: "striped-bass",
    species_id: "striped-bass",
    species_group: "temperate_bass",
    covers_species_ids: ["hybrid-striped-bass"],
    variants: [
      {
        conditions,
        size: sizeMin(min),
        bag: baseBag(daily ?? null, {
          combination_key: "striped_bass",
          ...(possession !== undefined ? { possession } : {}),
          ...(note ? { note } : {}),
        }),
        ...(culling ? { notes: culling } : {}),
        evidence: dedupeEvidence([
          ...evidenceOf("variants[0].size", sizeQuote, locator),
          ...evidenceOf("variants[0].bag.daily", bagQuote, locator),
          ...(note ? evidenceOf("variants[0].bag.note", note, locator) : []),
          ...(culling ? evidenceOf("variants[0].notes", culling, locator) : []),
          ...(boundary
            ? evidenceOf("variants[0].conditions.note", prose, locator)
            : []),
        ]),
      },
    ],
  });
}

function parseWhiteBass(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const prose = section.prose;
  const min = /no MLL/i.test(prose)
    ? null
    : numberMatch(prose, /minimum length = (\d+) inches/i) ?? null;
  const daily =
    numberMatch(prose, /daily bag is (\d+)/i) ??
    numberMatch(prose, /daily bag = (\d+)/i);
  pushSet(ctx, sets, usedKeys, [], {
    key: "white-bass",
    species_id: "white-bass",
    species_group: "temperate_bass",
    variants: [
      {
        conditions: yearRound(),
        size: sizeMin(min),
        bag: baseBag(daily ?? null),
        evidence: evidenceOf("variants[0]", prose, section.locator),
      },
    ],
  });
}

function parseWalleye(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const prose = section.prose;
  const note = sentenceWith(prose, /only two of the 5-fish daily bag/i);
  for (const species of [
    { key: "walleye", id: "walleye", group: "walleye" as const },
    { key: "saugeye", id: "saugeye", group: "saugeye" as const },
  ]) {
    pushSet(ctx, sets, usedKeys, [], {
      key: species.key,
      species_id: species.id,
      species_group: species.group,
      variants: [
        {
          conditions: yearRound(),
          size: sizeMin(null),
          bag: baseBag(5, { note }),
          evidence: evidenceOf("variants[0]", prose, section.locator),
        },
      ],
    });
  }
}

function parseTrout(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const prose = section.prose;
  const locator = section.locator;
  const slot = prose.match(
    /length limit is a (\d+)\s*[–-]\s*(\d+) inch slot/i,
  );
  const min = slot
    ? undefined
    : /no minimum length/i.test(prose)
      ? null
      : numberMatch(prose, /minimum length(?: limit)? (?:=|is) (\d+) inches/i) ?? null;
  const daily =
    numberMatch(prose, /daily bag(?: limit)? (?:=|is) (\d+)/i) ??
    (/daily bag limit is one fish/i.test(prose) ? 1 : null);
  const sublimit = sentenceWith(prose, /only one trout \d+ inches or longer/i);
  const gear = sentenceWith(prose, /Harvest of trout is by artificial lures only/i);
  const sizeQuote = slot
    ? sentenceWith(prose, /length limit is a \d+\s*[–-]\s*\d+ inch slot/i)
    : sentenceWith(prose, /minimum length(?: limit)? (?:=|is) \d+ inches/i) ??
      sentenceWith(prose, /no minimum length/i);
  const bagQuote =
    sentenceWith(prose, /daily bag(?: limit)? (?:=|is) \d+/i) ??
    sentenceWith(prose, /daily bag limit is one fish/i);
  pushSet(ctx, sets, usedKeys, [], {
    key: "trout",
    species_id: "trout",
    species_group: "trout",
    variants: [
      {
        conditions: {
          date_window: "year_round",
          ...(gear ? { gear, decision_impact: "blocking" as const } : {}),
        },
        size: slot
          ? { slot_min: Number(slot[1]), slot_max: Number(slot[2]), unit: "in" }
          : sizeMin(min ?? null),
        bag: baseBag(daily, {
          combination_key: "trout",
          ...(sublimit ? { note: sublimit } : {}),
        }),
        evidence: dedupeEvidence([
          ...evidenceOf("variants[0].size", sizeQuote, locator),
          ...evidenceOf("variants[0].bag.daily", bagQuote, locator),
          ...(sublimit ? evidenceOf("variants[0].bag.note", sublimit, locator) : []),
          ...(gear ? evidenceOf("variants[0].conditions.gear", gear, locator) : []),
        ]),
      },
    ],
  });
}

function parseCarp(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const prose = section.prose;
  const note = /only one carp 33 inches or greater/i.test(prose)
    ? sentenceWith(prose, /For common carp, only one carp/i)
    : "No limit";
  pushSet(ctx, sets, usedKeys, [], {
    key: "common-carp",
    species_id: "common-carp",
    species_group: "other",
    variants: [
      {
        conditions: yearRound(),
        size: sizeMin(null),
        bag: baseBag(null, { note }),
        evidence: evidenceOf("variants[0]", prose, section.locator),
      },
    ],
  });
}

function parseNoLimitSection(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  key: string,
  speciesId: string,
): void {
  pushSet(ctx, sets, usedKeys, [], {
    key,
    species_id: speciesId,
    species_group: "sunfish",
    variants: [
      {
        conditions: yearRound(),
        size: sizeMin(null),
        bag: baseBag(null, { note: "No limit" }),
        evidence: evidenceOf("variants[0]", section.prose, section.locator),
      },
    ],
  });
}

function parseCatchRelease(
  section: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  catchRelease: { ids: Set<string>; groups: Set<string> },
): void {
  const prose = section.prose;
  if (/all species of black bass/i.test(prose)) {
    catchRelease.groups.add("black_bass");
    pushSet(ctx, sets, usedKeys, [], {
      key: "black-bass",
      species_group: "black_bass",
      variants: [
        {
          conditions: yearRound(),
          bag: baseBag(0, { note: "Catch and release only." }),
          evidence: evidenceOf("variants[0].bag.daily", prose, section.locator),
        },
      ],
    });
    return;
  }

  const matches: Array<{ id: string; group: SpeciesGroup }> = [];
  for (const [name, species] of Object.entries(SPECIES_BY_HEADING)) {
    if (new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(prose)) {
      matches.push({ id: species.id, group: species.group });
    }
  }
  if (matches.length === 0) {
    catchRelease.groups.add("other");
  }
  for (const species of matches) {
    catchRelease.ids.add(species.id);
    pushSet(ctx, sets, usedKeys, [], {
      key: species.id,
      species_id: species.id,
      species_group: species.group,
      variants: [
        {
          conditions: yearRound(),
          bag: baseBag(0, { note: "Catch and release only." }),
          evidence: evidenceOf("variants[0].bag.daily", prose, section.locator),
        },
      ],
    });
  }
}

function addGeneralBagBlackBassMin(
  note: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
): void {
  const bagQuote =
    sentenceWith(note.prose, /Daily bag limit = 5 \(all species combined\)/i) ?? note.prose;
  const sizeQuote =
    sentenceWith(note.prose, /No minimum length limits except black bass/i) ?? note.prose;
  for (const species of GENERAL_GROUPS) {
    pushSet(ctx, sets, usedKeys, [], {
      key: species.id,
      species_id: species.id,
      species_group: species.group,
      ...(species.covers ? { covers_species_ids: species.covers } : {}),
      variants: [
        {
          conditions: yearRound(),
          size: species.blackBass ? sizeMin(14) : sizeMin(null),
          bag: baseBag(5, {
            combination_key: "all_species",
            note: "All species combined; only 1 may be a black bass.",
          }),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].size", sizeQuote, note.locator),
            ...evidenceOf("variants[0].bag.daily", bagQuote, note.locator),
            ...evidenceOf("variants[0].bag.note", bagQuote, note.locator),
          ]),
        },
      ],
    });
  }
}

function addGeneralBagAllSpecies(
  note: Section,
  ctx: WaterbodyParseContext,
  sets: RegulationSet[],
  usedKeys: Set<string>,
  catchRelease: { ids: Set<string>; groups: Set<string> },
): void {
  const bagQuote =
    sentenceWith(note.prose, /Daily bag limit of 5 fish/i) ?? note.prose;
  const sizeQuote =
    sentenceWith(note.prose, /No minimum length limits/i) ?? note.prose;
  for (const species of EXACT_SPECIES) {
    if (catchRelease.ids.has(species.id) || catchRelease.groups.has(species.group)) {
      continue;
    }
    pushSet(ctx, sets, usedKeys, [], {
      key: species.id,
      species_id: species.id,
      species_group: species.group,
      variants: [
        {
          conditions: yearRound(),
          size: sizeMin(null),
          bag: baseBag(5, {
            combination_key: "all_species",
            note: "All species combined; excludes species listed as catch and release only.",
          }),
          evidence: dedupeEvidence([
            ...evidenceOf("variants[0].size", sizeQuote, note.locator),
            ...evidenceOf("variants[0].bag.daily", bagQuote, note.locator),
            ...evidenceOf("variants[0].bag.note", bagQuote, note.locator),
          ]),
        },
      ],
    });
  }
}

function attachCommon(
  set: RegulationSet,
  gearText: string | undefined,
  gearQuote: string | undefined,
  gearLocator: string | undefined,
  infoNotes: Array<{ text: string; locator: string; label?: string }>,
): void {
  for (const [index, variant] of set.variants.entries()) {
    const conditions = variant.conditions;
    if (gearText && !conditions.gear) {
      conditions.gear = gearText;
      variant.evidence = dedupeEvidence([
        ...(variant.evidence ?? []),
        ...evidenceOf(
          `variants[${index}].conditions.gear`,
          gearQuote ?? gearText,
          gearLocator ?? "Gear restrictions",
        ),
      ]);
    }
    if (infoNotes.length > 0) {
      const existing = variant.notes ? [variant.notes] : [];
      const notes = infoNotes.map((item) =>
        item.label ? `${item.label}: ${item.text}` : item.text,
      );
      variant.notes = [...existing, ...notes].join(" ");
      variant.evidence = dedupeEvidence([
        ...(variant.evidence ?? []),
        ...infoNotes.flatMap((item) =>
          evidenceOf(`variants[${index}].notes`, item.text, item.locator),
        ),
      ]);
    }
  }
}

function parseLooseNumber(value: number | undefined): number | null {
  return value ?? null;
}
