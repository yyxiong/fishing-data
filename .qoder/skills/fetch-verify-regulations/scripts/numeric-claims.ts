export interface NumericSize {
  min?: number | null;
  max?: number | null;
  slot_min?: number | null;
  slot_max?: number | null;
  note?: string;
}

export interface NumericBag {
  daily?: number | null;
  possession?: number | null;
  possession_exception?: boolean;
  note?: string;
}

export interface NumericVariant {
  size?: NumericSize;
  bag?: NumericBag;
  notes?: string;
}

export type ClaimDimension = "size" | "bag";
export type ClaimField =
  | "min"
  | "max"
  | "slot_min"
  | "slot_max"
  | "daily"
  | "possession"
  | "note";

export interface NumericClaim {
  dimension: ClaimDimension;
  field: ClaimField;
  value: number;
  label: string;
  accept?: ClaimField[];
}

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

const NUM = String.raw`(\d[\d,]*|one|two|three|four|five|six|seven|eight|nine|ten)`;

function toNumber(value: string): number {
  const word = WORD_NUMBERS[value.toLowerCase()];
  if (word != null) return word;
  return Number(value.replace(/,/g, ""));
}

function wordRe(source: string): RegExp {
  return new RegExp(source.replaceAll("{N}", NUM), "gi");
}

export function numericClaims(quote: string): NumericClaim[] {
  const claims = new Map<string, NumericClaim>();
  const add = (
    dimension: ClaimDimension,
    field: ClaimField,
    value: number,
    label: string,
    accept?: ClaimField[],
  ): void => {
    claims.set(`${dimension}:${field}:${value}`, { dimension, field, value, label, accept });
  };

  for (const match of quote.matchAll(
    /([\d,]+)\s*[-–—]\s*([\d,]+)\s*["”]?\s*(?:inch(?:es)?)?\s*slot/gi,
  )) {
    add("size", "slot_min", toNumber(match[1]), "slot minimum");
    add("size", "slot_max", toNumber(match[2]), "slot maximum");
  }
  for (const match of quote.matchAll(
    wordRe(
      "less than {N} inches?(?: in length)? or greater than {N} inches?(?: in length)?",
    ),
  )) {
    add("size", "slot_min", toNumber(match[1]), "slot minimum", ["slot_min", "min"]);
    add("size", "slot_max", toNumber(match[2]), "slot maximum", [
      "slot_max",
      "max",
      "slot_min",
    ]);
  }
  for (const match of quote.matchAll(wordRe("minimum size(?: limit)? is {N} inches"))) {
    add("size", "min", toNumber(match[1]), "minimum length");
  }
  for (const match of quote.matchAll(wordRe("must be {N} inches or greater"))) {
    add("size", "min", toNumber(match[1]), "minimum length");
  }
  for (const match of quote.matchAll(wordRe("must be {N} inches or less"))) {
    add("size", "max", toNumber(match[1]), "maximum length");
  }
  for (const match of quote.matchAll(wordRe("minimum length(?: limit)? (?:=|is|of) {N}"))) {
    add("size", "min", toNumber(match[1]), "minimum length");
  }
  for (const match of quote.matchAll(wordRe("maximum length(?: limit)? (?:=|is|of) {N}"))) {
    add("size", "max", toNumber(match[1]), "maximum length");
  }
  for (const match of quote.matchAll(/only those ([\d,]+) inches in length or less/gi)) {
    add("size", "max", toNumber(match[1]), "maximum length");
  }
  for (const match of quote.matchAll(wordRe("only (?:one|1|two|2|[3-9]|\\d+) over {N} inches?"))) {
    add("bag", "note", toNumber(match[1]), "one-over sublimit");
  }
  for (const match of quote.matchAll(wordRe("more than one [^.]*?over {N} inches?"))) {
    add("bag", "note", toNumber(match[1]), "one-over sublimit");
  }
  for (const match of quote.matchAll(wordRe("may include one [^.]*?over {N} inches?"))) {
    add("bag", "note", toNumber(match[1]), "one-over sublimit");
  }
  for (const match of quote.matchAll(wordRe("not more than {N} may be"))) {
    add("bag", "note", toNumber(match[1]), "sub-limit");
  }
  for (const match of quote.matchAll(wordRe("possession limit for [^.]*? is {N}"))) {
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  for (const match of quote.matchAll(wordRe("daily and possession limit[^.]*?is {N}"))) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  for (const match of quote.matchAll(wordRe("possession and daily limit[^.]*?is {N}"))) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  for (const match of quote.matchAll(wordRe("{N} in (?:the )?aggregate"))) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  for (const match of quote.matchAll(wordRe("{N} daily; {N} in possession"))) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
    add("bag", "possession", toNumber(match[2]), "possession limit");
  }
  for (const match of quote.matchAll(wordRe("{N}\\s+Continuous"))) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  for (const match of quote.matchAll(wordRe("Continuous\\.\\s*{N}\\."))) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  for (const match of quote.matchAll(/daily bag and possession limit\s*=\s*([\d,]+)/gi)) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  for (const match of quote.matchAll(/daily bag(?: limit)? for [^.;]+?\s*(?:=|is)\s*([\d,]+)/gi)) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
  }
  for (const match of quote.matchAll(/daily bag(?: limit)?\s*(?:=|is|of)\s*([\d,]+)/gi)) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
  }
  for (const match of quote.matchAll(/daily bag for all black bass species is ([\d,]+)/gi)) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
  }
  for (const match of quote.matchAll(/([\d,]+)\s*\(in any combination/gi)) {
    add("bag", "daily", toNumber(match[1]), "daily bag");
  }
  for (const match of quote.matchAll(/possession limit\s*(?:=|is|of)\s*([\d,]+)/gi)) {
    add("bag", "possession", toNumber(match[1]), "possession limit");
  }
  // Michigan ArcGIS DPL and species-minimum rows.
  for (const match of quote.matchAll(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\s*\(\s*(\d+)\s*\)\s*trout/gi,
  )) {
    add("bag", "daily", toNumber(match[1] || match[2]), "daily bag");
  }
  for (const match of quote.matchAll(/(\d+)\s*fish(?:,| in any combination)/gi)) {
    add("bag", "note", toNumber(match[1]), "total fish sublimit");
  }
  for (const match of quote.matchAll(/no more than\s+(\d+)\s+trout\s+(\d+)[^.]*?or greater/gi)) {
    add("bag", "note", toNumber(match[1]), "trout sublimit");
    add("bag", "note", toNumber(match[2]), "trout size sublimit");
  }
  for (const match of quote.matchAll(/no more than\s+(\d+)\s+fish of any one species/gi)) {
    add("bag", "daily", toNumber(match[1]), "per-species daily bag");
  }
  for (const match of quote.matchAll(/up to\s+(\d+)\s+salmon/gi)) {
    add("bag", "daily", toNumber(match[1]), "salmon daily bag");
  }
  for (const match of quote.matchAll(/no more than\s+(\d+)\s+Lake Trout/gi)) {
    add("bag", "daily", toNumber(match[1]), "lake trout daily bag");
  }
  for (const match of quote.matchAll(/\b(BKT|BNT|RBT|SPL|LKT|CHS|CNS|PKS|ALS):\s*(\d+)/g)) {
    add("size", "min", toNumber(match[2]), "minimum length");
  }
  return [...claims.values()];
}

export function fieldValue(variant: NumericVariant, field: ClaimField): number | undefined {
  if (field === "note") return undefined;
  const source = field === "daily" || field === "possession" ? variant.bag : variant.size;
  if (!source) return undefined;
  const value = source[field as keyof typeof source];
  return typeof value === "number" ? value : undefined;
}

function claimMatches(variant: NumericVariant, claim: NumericClaim): boolean {
  if (claim.field === "note") {
    const notes = [variant.bag?.note, variant.size?.note, variant.notes]
      .filter(Boolean)
      .join(" ");
    return new RegExp(`(^|\\D)${claim.value}(\\D|$)`).test(notes);
  }
  if (
    claim.field === "possession" &&
    variant.bag?.possession_exception === true &&
    claim.value === variant.bag.daily
  ) {
    // An aggregate daily-limit quote also implies a matching possession limit.
    // A source-backed local possession exception overrides only that implication.
    return true;
  }
  const fields = claim.accept ?? [claim.field];
  return fields.some((field) => fieldValue(variant, field) === claim.value);
}

export function auditNumericClaims(
  variant: NumericVariant,
  quote: string,
  fileVariants: NumericVariant[],
): { checked: number; unexplained: NumericClaim[] } {
  const claims = numericClaims(quote);
  const unexplained = claims.filter((claim) => {
    if (claimMatches(variant, claim)) return false;
    return !fileVariants.some((other) => claimMatches(other, claim));
  });
  return { checked: claims.length, unexplained };
}
