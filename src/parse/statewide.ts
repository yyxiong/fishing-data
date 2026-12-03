import * as cheerio from "cheerio";
import type { Bag, Effective, Evidence, RegulationSet, Size, Variant } from "../schema";
import { cleanText, headingId, inferSpeciesGroup, parseAliases, parseCombination, parseDailyBag, parseLength } from "./text";

export interface ParseContext {
  state: string;
  sourceId: string;
  effective: Effective;
  verifiedAt: string;
}

export interface ParseStatewideResult {
  sets: RegulationSet[];
  warnings: string[];
}

function findKey(pairs: Record<string, string>, fragment: string): string | undefined {
  return Object.keys(pairs).find((key) => key.toLowerCase().includes(fragment));
}

export function parseStatewide(html: string, ctx: ParseContext): ParseStatewideResult {
  const $ = cheerio.load(html);
  const warnings: string[] = [];
  const sets: RegulationSet[] = [];

  $("div.print-container").each((_, element) => {
    const block = $(element);
    const heading = block.find("h2").first();
    const name = cleanText(heading.text());
    if (!name) return;

    const speciesId = heading.find("a[id]").first().attr("id") ?? headingId(name);
    const dl = block.find("dl").first();
    if (!dl.length) {
      warnings.push(`${name}: missing definition list`);
      return;
    }

    const pairs: Record<string, string> = {};
    dl.children("dt").each((__, dt) => {
      const key = cleanText($(dt).text()).replace(/:$/, "");
      if (!key) return;
      pairs[key] = cleanText($(dt).next("dd").text());
    });

    const dailyKey = findKey(pairs, "daily bag");
    const lengthKey = findKey(pairs, "minimum length");
    const aliasKey = findKey(pairs, "also known");
    const noHarvestKey = Object.keys(pairs).find((key) => /no harvest/i.test(key));
    const usedKeys = new Set([dailyKey, lengthKey, aliasKey, noHarvestKey].filter(Boolean) as string[]);

    const dailyText = dailyKey ? pairs[dailyKey] ?? "" : "";
    const parsedBag = parseDailyBag(dailyText);
    const bag: Bag = { daily: parsedBag.daily };

    if (noHarvestKey) {
      bag.daily = 0;
      bag.note = "No harvest allowed";
    } else if (parsedBag.note) {
      bag.note = parsedBag.note;
    }

    const combination = parseCombination(`${name} ${dailyText}`);
    if (combination) bag.combination_key = combination;

    const sizeResult = lengthKey ? parseLength(pairs[lengthKey] ?? "") : { kind: "unknown" as const };
    let size: Size | undefined;
    if (sizeResult.kind === "slot") {
      size = { slot_min: sizeResult.slot_min, slot_max: sizeResult.slot_max, unit: "in" };
    } else if (sizeResult.kind === "min") {
      size = { min: sizeResult.min, unit: "in" };
    } else if (sizeResult.kind === "none") {
      size = { min: null, unit: "in" };
    }

    const reportingKey = findKey(pairs, "reporting");
    const extraNotes = Object.entries(pairs)
      .filter(([key, value]) => value && !usedKeys.has(key) && key !== reportingKey)
      .map(([key, value]) => `${key}: ${value}`);
    if (reportingKey && pairs[reportingKey]) usedKeys.add(reportingKey);

    const notes = extraNotes.join("; ");

    const evidence: Evidence[] = [];
    if (dailyKey) {
      evidence.push({
        field_path: "variants[0].bag.daily",
        quote: `${dailyKey}: ${pairs[dailyKey] || "(blank)"}`,
        locator: `${name} > dl`,
      });
    }
    if (lengthKey) {
      evidence.push({
        field_path: "variants[0].size",
        quote: `${lengthKey}: ${pairs[lengthKey] || "(blank)"}`,
        locator: `${name} > dl`,
      });
    }
    if (notes) {
      evidence.push({
        field_path: "variants[0].notes",
        quote: notes,
        locator: `${name} > dl`,
      });
    }
    if (evidence.length === 0) {
      evidence.push({
        field_path: "variants[0]",
        quote: noHarvestKey ?? name,
        locator: `${name} > dl`,
      });
    }

    const setId = `${ctx.state.toLowerCase()}-statewide-${speciesId}`;
    const variant: Variant = {
      id: `${setId}:default`,
      conditions: { date_window: "year_round" },
      bag,
      ...(size ? { size } : {}),
      ...(reportingKey && pairs[reportingKey] ? { reporting: pairs[reportingKey] } : {}),
      ...(notes ? { notes } : {}),
      evidence,
    };

    const aliases = aliasKey ? parseAliases(pairs[aliasKey] ?? "") : [];

    sets.push({
      id: setId,
      species_id: speciesId,
      species_group: inferSpeciesGroup(name),
      state: ctx.state,
      scope: "statewide",
      source_id: ctx.sourceId,
      effective: { ...ctx.effective },
      ...(aliases.length ? { aliases } : {}),
      variants: [variant],
      status: "draft",
      verified: {
        at: ctx.verifiedAt,
        by: "auto-extract",
      },
    });
  });

  if (sets.length === 0) warnings.push("no regulation blocks found in statewide page");
  return { sets, warnings };
}
