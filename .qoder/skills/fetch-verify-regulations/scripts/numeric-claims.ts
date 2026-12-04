export interface NumericSize {
  min?: number | null;
  max?: number | null;
  slot_min?: number;
  slot_max?: number;
}

export interface NumericBag {
  daily?: number | null;
  possession?: number | null;
}

export interface NumericVariant {
  size?: NumericSize;
  bag?: NumericBag;
}

export type ClaimDimension = "size" | "bag";
export type ClaimField = "min" | "max" | "slot_min" | "slot_max" | "daily" | "possession";

export interface NumericClaim {
  dimension: ClaimDimension;
  field: ClaimField;
  value: number;
  label: string;
}

function toNumber(value: string): number {
  return Number(value.replace(/,/g, ""));
}

export function numericClaims(quote: string): NumericClaim[] {
  const claims = new Map<string, NumericClaim>();
  const add = (
    dimension: ClaimDimension,
    field: ClaimField,
    value: number,
    label: string,
  ): void => {
    claims.set(`${dimension}:${field}:${value}`, { dimension, field, value, label });
  };

  for (const match of quote.matchAll(
    /([\d,]+)\s*[-–—]\s*([\d,]+)\s*["”]?\s*(?:inch(?:es)?)?\s*slot/gi,
  )) {
    add("size", "slot_min", toNumber(match[1]), "slot minimum");
    add("size", "slot_max", toNumber(match[2]), "slot maximum");
  }
  for (const match of quote.matchAll(/minimum length(?: limit)?\s*(?:=|is|of)\s*([\d,]+)/gi)) {
    add("size", "min", toNumber(match[1]), "minimum length");
  }
  for (const match of quote.matchAll(/maximum length(?: limit)?\s*(?:=|is|of)\s*([\d,]+)/gi)) {
    add("size", "max", toNumber(match[1]), "maximum length");
  }
  for (const match of quote.matchAll(/only those ([\d,]+) inches in length or less/gi)) {
    add("size", "max", toNumber(match[1]), "maximum length");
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
  return [...claims.values()];
}

export function fieldValue(variant: NumericVariant, field: ClaimField): number | undefined {
  const source = field === "daily" || field === "possession" ? variant.bag : variant.size;
  if (!source) return undefined;
  const value = source[field as keyof typeof source];
  return typeof value === "number" ? value : undefined;
}

export function auditNumericClaims(
  variant: NumericVariant,
  quote: string,
  fileVariants: NumericVariant[],
): { checked: number; unexplained: NumericClaim[] } {
  const claims = numericClaims(quote);
  const unexplained = claims.filter((claim) => {
    if (fieldValue(variant, claim.field) === claim.value) return false;
    return !fileVariants.some((other) => fieldValue(other, claim.field) === claim.value);
  });
  return { checked: claims.length, unexplained };
}
