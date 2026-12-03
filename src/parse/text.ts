import type { SpeciesGroup } from "../schema";
import { normalizeSpace, slugify } from "../util";

export function cleanText(value: string): string {
  return normalizeSpace(value);
}

export interface ParsedLength {
  kind: "slot" | "min" | "none" | "unknown";
  min?: number;
  max?: number;
  slot_min?: number;
  slot_max?: number;
}

export function parseLength(value: string): ParsedLength {
  const text = cleanText(value).replace(/[–—]/g, "-");
  if (!text) return { kind: "unknown" };
  if (/^no\s*(limit|minimum)|^none\b|no minimum/i.test(text)) return { kind: "none" };

  const slot = text.match(/(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(?:in|inch|inches|"|”)/i);
  if (slot) {
    return { kind: "slot", slot_min: Number(slot[1]), slot_max: Number(slot[2]) };
  }

  const single = text.match(/(\d+(?:\.\d+)?)\s*(?:in|inch|inches|"|”)/i);
  if (single) return { kind: "min", min: Number(single[1]) };

  return { kind: "unknown" };
}

export interface ParsedBag {
  daily: number | null;
  note?: string;
}

export function parseDailyBag(value: string): ParsedBag {
  const text = cleanText(value);
  if (!text) return { daily: null };
  if (/no harvest/i.test(text)) return { daily: 0, note: "No harvest allowed" };
  if (/no limit/i.test(text)) return { daily: null, note: text };

  const leading = text.match(/^(\d+)/);
  if (!leading) return { daily: null, note: text };

  const paren = text.match(/\(([^)]+)\)/);
  return {
    daily: Number(leading[1]),
    ...(paren ? { note: paren[1] } : {}),
  };
}

export function parseCombination(value: string): string | undefined {
  if (!/any combination/i.test(value)) return undefined;
  if (/largemouth|smallmouth|spotted|guadalupe|alabama/i.test(value)) return "black_bass";
  if (/channel|blue catfish/i.test(value)) return "channel_catfish";
  if (/crappie/i.test(value)) return "crappie";
  if (/trout/i.test(value)) return "trout";
  if (/striped|hybrid/i.test(value)) return "striped_bass";
  return "any_combination";
}

export function parseAliases(value: string): string[] {
  return cleanText(value)
    .split(/\s+or\s+|,\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function headingId(name: string): string {
  const overrides: Array<[RegExp, string]> = [
    [/^gar\b.*alligator/i, "gar-alligator"],
    [/^paddlefish/i, "paddlefish"],
    [/^saugeye/i, "saugeye"],
    [/^shad\b/i, "shad"],
    [/^sunfish/i, "sunfish"],
  ];
  for (const [pattern, id] of overrides) {
    if (pattern.test(name)) return id;
  }
  return slugify(name);
}

export function inferSpeciesGroup(name: string): SpeciesGroup {
  if (/black bass|largemouth|smallmouth|spotted|guadalupe|alabama bass/i.test(name)) {
    return "black_bass";
  }
  if (/catfish/i.test(name)) return "catfish";
  if (/crappie/i.test(name)) return "crappie";
  if (/striped|white bass|yellow bass|hybrid/i.test(name)) return "temperate_bass";
  if (/trout/i.test(name)) return "trout";
  if (/walleye/i.test(name)) return "walleye";
  if (/saugeye/i.test(name)) return "saugeye";
  if (/gar/i.test(name)) return "gar";
  if (/sunfish|bluegill|redear|warmouth/i.test(name)) return "sunfish";
  if (/shad/i.test(name)) return "shad";
  if (/paddlefish/i.test(name)) return "paddlefish";
  return "other";
}

export interface SeasonWindow {
  start: string;
  end: string;
}

const MONTH_PATTERN =
  "(January|February|March|April|May|June|July|August|September|October|November|December)";

const MONTH_NUMBER: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};

export function findSeasonWindows(prose: string): SeasonWindow[] {
  const pattern = new RegExp(
    `(?:from\\s+)?${MONTH_PATTERN}(?:\\s+(\\d{1,2})(?:st|nd|rd|th)?)?\\s+(?:through|to|until)\\s+(?:the\\s+last\\s+day\\s+of\\s+)?${MONTH_PATTERN}(?:\\s+(\\d{1,2})(?:st|nd|rd|th)?)?`,
    "gi",
  );
  const windows: SeasonWindow[] = [];
  for (const match of prose.matchAll(pattern)) {
    const startMonth = MONTH_NUMBER[match[1]?.toLowerCase() ?? ""];
    const endMonth = MONTH_NUMBER[match[3]?.toLowerCase() ?? ""];
    if (!startMonth || !endMonth) continue;
    const startDay = (match[2] ?? "1").padStart(2, "0");
    const endDay = match[4] ? match[4].padStart(2, "0") : "last";
    windows.push({ start: `${startMonth}-${startDay}`, end: `${endMonth}-${endDay}` });
  }
  return windows;
}
