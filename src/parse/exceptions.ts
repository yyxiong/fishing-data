import * as cheerio from "cheerio";
import type { WaterbodyMeta } from "../schema";
import { cleanText } from "./text";
import { slugify } from "../util";

export interface ParseExceptionsResult {
  waterbodies: WaterbodyMeta[];
  warnings: string[];
}

export function parseExceptions(
  html: string,
  options: { state: string; baseUrl: string },
): ParseExceptionsResult {
  const $ = cheerio.load(html);
  const warnings: string[] = [];
  const waterbodies: WaterbodyMeta[] = [];
  const seenIds = new Set<string>();
  const seenOfficialIds = new Set<string>();

  $("a[href*='fishregs2.php?water=']").each((_, element) => {
    const href = $(element).attr("href");
    const name = cleanText($(element).text());
    if (!href || !name) return;

    let parsed: URL;
    try {
      parsed = new URL(href, options.baseUrl);
    } catch {
      warnings.push(`unparseable waterbody link: ${href}`);
      return;
    }

    const officialId = parsed.searchParams.get("water")?.trim();
    if (!officialId) {
      warnings.push(`waterbody link without water id: ${href}`);
      return;
    }
    if (seenOfficialIds.has(officialId)) return;
    seenOfficialIds.add(officialId);

    const prefix = options.state.toLowerCase();
    let id = `${prefix}-${slugify(name)}`;
    if (seenIds.has(id)) id = `${id}-${officialId}`;
    seenIds.add(id);

    waterbodies.push({
      id,
      state: options.state,
      name,
      official_water_id: officialId,
      type: officialId.toLowerCase() === "cfl0" ? "community" : "unknown",
      url: parsed.toString(),
    });
  });

  if (waterbodies.length === 0) warnings.push("no waterbody links found in exceptions page");
  return { waterbodies, warnings };
}
