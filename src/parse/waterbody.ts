import * as cheerio from "cheerio";
import type { Conditions, Effective, Evidence, RegulationSet, Variant, WaterbodyMeta } from "../schema";
import { cleanText, findSeasonWindows, inferSpeciesGroup } from "./text";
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
}

export interface ParseWaterbodyResult {
  waterbody: WaterbodyMeta;
  sets: RegulationSet[];
  warnings: string[];
}

export function parseWaterbody(html: string, ctx: WaterbodyParseContext): ParseWaterbodyResult {
  const $ = cheerio.load(html);
  const warnings: string[] = [];

  const headingText = cleanText($("h1").first().text());
  const name =
    ctx.waterbodyName ??
    (cleanText(headingText.replace(/^Fishing Regulations for\s+/i, "")) || ctx.waterbodyId);
  const county = name.match(/\(([^)]*County)\)/i)?.[1];

  let dl = $("#maincontent dl").first();
  if (!dl.length) dl = $("dl").first();

  const sets: RegulationSet[] = [];
  const usedIds = new Set<string>();

  dl.children("dt").each((_, dt) => {
    const groupName = cleanText($(dt).text());
    if (!groupName) return;

    const dd = $(dt).next("dd");
    if (!dd.length) return;

    const paragraphs = dd
      .find("p")
      .map((__, p) => cleanText($(p).text()))
      .get()
      .filter(Boolean);
    const prose = paragraphs.length ? paragraphs.join("\n") : cleanText(dd.text());
    if (!prose) return;

    const windows = findSeasonWindows(prose);
    const conditions: Conditions = {};
    if (windows.length === 1) {
      conditions.date_window = `${windows[0].start}..${windows[0].end}`;
    } else if (windows.length > 1) {
      conditions.note = `Seasonal windows: ${windows.map((w) => `${w.start}..${w.end}`).join(", ")}`;
      warnings.push(`${name} > ${groupName}: ${windows.length} seasonal windows; manual variant split required`);
    }

    const baseId = `${ctx.state.toLowerCase()}-${slugify(name)}-${slugify(groupName)}`;
    let setId = baseId;
    let suffix = 2;
    while (usedIds.has(setId)) {
      setId = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(setId);

    const evidence: Evidence = {
      field_path: "variants[0].notes",
      quote: prose,
      locator: `${name} > ${groupName} > dd`,
    };

    const variant: Variant = {
      id: `${setId}:draft`,
      conditions,
      notes: prose,
      evidence: [evidence],
    };

    sets.push({
      id: setId,
      species_group: inferSpeciesGroup(groupName),
      state: ctx.state,
      scope: "waterbody",
      waterbody_id: ctx.waterbodyId,
      source_id: ctx.sourceId,
      effective: { ...ctx.effective },
      variants: [variant],
      status: "draft",
      verified: {
        at: ctx.verifiedAt,
        by: "auto-extract",
      },
    });
    warnings.push(`${name} > ${groupName}: prose captured; numeric limits require manual extraction`);
  });

  if (sets.length === 0) warnings.push(`${name}: no regulation sections found in waterbody page`);

  const waterbody: WaterbodyMeta = {
    id: ctx.waterbodyId,
    state: ctx.state,
    name,
    official_water_id: ctx.officialWaterId,
    type: "unknown",
    url: ctx.url,
    ...(county ? { county } : {}),
  };

  return { waterbody, sets, warnings };
}
