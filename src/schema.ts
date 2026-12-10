import { z } from "zod";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export const isoDate = z.string().refine(isIsoDate, "expected a real YYYY-MM-DD date");

export const stateCode = z.string().regex(/^[A-Z]{2}$/, "expected a 2-letter state code");

export const UNIT = ["in", "cm"] as const;
export const unit = z.enum(UNIT);

export const SCOPE = ["statewide", "waterbody"] as const;
export const scope = z.enum(SCOPE);

export const STATUS = ["draft", "published"] as const;
export const status = z.enum(STATUS);

export const WATER_TYPE = [
  "reservoir",
  "lake",
  "river",
  "creek",
  "pond",
  "coastal",
  "community",
  "unknown",
] as const;
export const waterType = z.enum(WATER_TYPE);

export const REGION = [
  "Panhandle Plains",
  "Prairies & Lakes",
  "Pineywoods",
  "Gulf Coast",
  "South Texas Plains",
  "Hill Country",
  "Big Bend Country",
] as const;
export const region = z.enum(REGION);

export const SPECIES_GROUP = [
  "black_bass",
  "temperate_bass",
  "catfish",
  "crappie",
  "trout",
  "salmon",
  "walleye",
  "saugeye",
  "pike",
  "muskellunge",
  "perch",
  "gar",
  "sunfish",
  "shad",
  "paddlefish",
  "other",
] as const;
export const speciesGroup = z.enum(SPECIES_GROUP);

export const dateWindow = z.string().refine((v) => {
  if (v === "year_round") return true;
  const absolute = v.match(/^(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})$/);
  if (absolute) return isIsoDate(absolute[1]) && isIsoDate(absolute[2]) && absolute[1] <= absolute[2];
  return /^(0[1-9]|1[0-2])-([0-2]\d|3[01])\.\.(0[1-9]|1[0-2])-(([0-2]\d|3[01])|last)$/.test(v);
}, "expected 'year_round', 'MM-DD..MM-DD' / 'MM-DD..MM-last', or 'YYYY-MM-DD..YYYY-MM-DD'");

export const effectiveSchema = z
  .object({
    from: isoDate,
    to: isoDate,
  })
  .strict()
  .refine((v) => v.from <= v.to, { message: "effective.from must be <= effective.to" });

export const snapshotSchema = z
  .object({
    url: z.string().url(),
    fetched_at: z.string().datetime(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export const sourceSchema = z
  .object({
    id: z.string().min(1),
    publisher: z.string().min(1),
    url: z.string().url().optional(),
    url_pattern: z.string().min(1).optional(),
    title: z.string().optional(),
    fetched_at: z.string().datetime().optional(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.url && !v.url_pattern) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "source needs url or url_pattern" });
    }
    if (v.url_pattern && !v.url_pattern.includes("{water_id}")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "url_pattern must contain {water_id}",
      });
    }
  });

export const evidenceSchema = z
  .object({
    field_path: z.string().min(1),
    quote: z.string().min(1),
    locator: z.string().min(1),
    source_id: z.string().min(1).optional(),
  })
  .strict();

export const NOTICE_KIND = ["closure", "emergency-order", "restriction"] as const;
export const noticeKind = z.enum(NOTICE_KIND);

export const noticeWindowSchema = z
  .object({
    from: isoDate,
    to: isoDate.optional(),
    announced: isoDate.optional(),
  })
  .strict()
  .refine((v) => !v.to || v.from <= v.to, {
    message: "notice effective.from must be <= effective.to",
    path: ["to"],
  });

export const noticeSchema = z
  .object({
    id: z.string().min(1),
    state: stateCode,
    kind: noticeKind,
    title: z.string().min(1),
    summary: z.string().min(1),
    effective: noticeWindowSchema,
    scope: z.enum(["statewide", "waterbody"]),
    waterbody_id: z.string().min(1).optional(),
    zone_key: z.string().min(1).optional(),
    species_ids: z.array(z.string().min(1)).min(1).optional(),
    source_id: z.string().min(1),
    evidence: evidenceSchema,
    status,
    verified: z
      .object({ at: isoDate, by: z.string().min(1) })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.scope === "statewide" && v.waterbody_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "statewide notice cannot have waterbody_id",
      });
    }
    if (v.scope === "waterbody" && !v.waterbody_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "waterbody notice needs waterbody_id",
      });
    }
    if (v.zone_key && v.scope !== "waterbody") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "zone_key is only valid on waterbody notices",
      });
    }
    const species = v.species_ids ?? [];
    if (new Set(species).size !== species.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "species_ids cannot contain duplicates",
      });
    }
  });

export const sizeSchema = z
  .object({
    min: z.number().min(0).max(100).nullable().optional(),
    max: z.number().min(0).max(100).nullable().optional(),
    max_exclusive: z.boolean().optional(),
    slot_min: z.number().min(0).max(100).nullable().optional(),
    slot_max: z.number().min(0).max(100).nullable().optional(),
    slot_min_inclusive: z.boolean().optional(),
    slot_max_inclusive: z.boolean().optional(),
    unit,
    note: z.string().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const hasSlot = v.slot_min != null || v.slot_max != null;
    if (hasSlot && v.max != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "size cannot mix slot_* with max",
      });
    }
    if (v.slot_min != null && v.slot_max != null && v.slot_min >= v.slot_max) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "slot_min must be < slot_max" });
    }
    if (v.min != null && v.max != null && v.min >= v.max) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "min must be < max" });
    }
    if (v.max_exclusive && v.max == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "max_exclusive requires max",
      });
    }
    if (v.slot_min_inclusive && v.slot_min == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "slot_min_inclusive requires slot_min",
      });
    }
    if (v.slot_max_inclusive && v.slot_max == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "slot_max_inclusive requires slot_max",
      });
    }
  });

export const bagSchema = z
  .object({
    daily: z.number().int().min(0).max(1000).nullable().optional(),
    possession: z.number().int().min(0).max(2000).nullable().optional(),
    combination_key: z.string().min(1).optional(),
    must_retain: z.boolean().optional(),
    possession_exception: z.boolean().optional(),
    undetermined: z.boolean().optional(),
    note: z.string().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.undetermined) return;
    if (v.note == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "undetermined bag requires a note pointing to the source rule",
      });
    }
    if (v.daily !== undefined || v.possession !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "undetermined bag cannot carry daily or possession values",
      });
    }
  });

export const CONDITION_IMPACT = ["advisory", "blocking"] as const;
export const conditionImpact = z.enum(CONDITION_IMPACT);

export const conditionsSchema = z
  .object({
    date_window: dateWindow.optional(),
    gear: z.string().optional(),
    bait: z.string().optional(),
    angler_type: z.string().optional(),
    decision_impact: conditionImpact.optional(),
    note: z.string().optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (
      v.decision_impact &&
      !v.gear &&
      !v.bait &&
      !v.angler_type &&
      !v.note
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "decision_impact requires gear, bait, angler_type, or note",
      });
    }
  });

export const seasonSchema = z
  .object({
    type: z.string().min(1),
    dates: z.string().min(1),
  })
  .strict();

export const variantSchema = z
  .object({
    id: z.string().min(1),
    conditions: conditionsSchema,
    size: sizeSchema.optional(),
    bag: bagSchema.optional(),
    season: seasonSchema.optional(),
    reporting: z.string().nullable().optional(),
    notes: z.string().optional(),
    evidence: z.array(evidenceSchema).optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const hasCondition =
      v.conditions.date_window != null ||
      v.conditions.gear != null ||
      v.conditions.bait != null ||
      v.conditions.angler_type != null ||
      v.conditions.decision_impact != null ||
      v.conditions.note != null;
    if (!v.size && !v.bag && !v.season && !v.reporting && !v.notes && !hasCondition) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "variant must carry at least one rule field",
      });
    }
  });

export const zoneSchema = z
  .object({
    key: z.string().min(1),
    label: z.string().min(1),
  })
  .strict();

export const pageSchema = z
  .object({
    slug: z.string().min(1),
    aliases: z.array(z.string()).optional(),
    page_value_score: z.number().min(0).max(100).optional(),
  })
  .strict();

export const regulationSetSchema = z
  .object({
    id: z.string().min(1),
    state: stateCode,
    scope,
    waterbody_id: z.string().min(1).optional(),
    water_type: waterType.optional(),
    species_id: z.string().min(1).optional(),
    species_group: speciesGroup.optional(),
    covers_species_ids: z.array(z.string().min(1)).optional(),
    zone: zoneSchema.optional(),
    effective: effectiveSchema,
    status,
    source_id: z.string().min(1),
    verified: z
      .object({ at: isoDate, by: z.string().min(1) })
      .strict()
      .optional(),
    variants: z.array(variantSchema).min(1),
    aliases: z.array(z.string()).optional(),
    page: pageSchema.optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.scope === "statewide" && v.waterbody_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "statewide set cannot have waterbody_id" });
    }
    if (v.scope === "waterbody" && !v.waterbody_id) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "waterbody set needs waterbody_id" });
    }
    if (!v.species_id && !v.species_group) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "set needs species_id or species_group" });
    }
  });

export const verifiedSchema = z
  .object({
    at: isoDate,
    by: z.string().min(1),
  })
  .strict();

export const latitude = z.number().min(-90).max(90);
export const longitude = z.number().min(-180).max(180);

export const coordinateSchema = z
  .object({
    lat: latitude,
    lon: longitude,
  })
  .strict();

export const geoBoundsSchema = z
  .object({
    north: latitude,
    south: latitude,
    east: longitude,
    west: longitude,
  })
  .strict()
  .refine((v) => v.north > v.south && v.east > v.west, {
    message: "geo bounds need north > south and east > west",
  });

export const waterbodyGeoSchema = z
  .object({
    center: coordinateSchema,
    bounds: geoBoundsSchema.optional(),
    source_id: z.string().min(1),
    verified: verifiedSchema,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.bounds) return;
    const { center, bounds } = v;
    if (
      center.lat < bounds.south ||
      center.lat > bounds.north ||
      center.lon < bounds.west ||
      center.lon > bounds.east
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "geo center must fall inside geo bounds",
        path: ["center"],
      });
    }
  });

export const ACCESS_KIND = ["boat_ramp", "bank_access", "pier", "other"] as const;
export const accessKind = z.enum(ACCESS_KIND);

export const accessPointSchema = z
  .object({
    name: z.string().min(1),
    kind: accessKind,
    lat: latitude,
    lon: longitude,
    url: z.string().url().optional(),
    note: z.string().optional(),
    source_id: z.string().min(1),
    verified: verifiedSchema,
  })
  .strict();

export const stockingRecordSchema = z
  .object({
    species_id: z.string().min(1),
    year: z.number().int().min(1900).max(2100),
    size: z.string().min(1).optional(),
    count: z.number().int().min(0).optional(),
    note: z.string().optional(),
    source_id: z.string().min(1),
    verified: verifiedSchema,
  })
  .strict();

export const ATTRACTOR_KIND = ["brush_pile", "reef", "other"] as const;
export const attractorKind = z.enum(ATTRACTOR_KIND);

export const attractorSchema = z
  .object({
    name: z.string().min(1),
    kind: attractorKind,
    lat: latitude,
    lon: longitude,
    depth_ft: z.number().min(0).max(500).optional(),
    note: z.string().optional(),
    source_id: z.string().min(1),
    verified: verifiedSchema,
  })
  .strict();

export const waterbodyMetaSchema = z
  .object({
    id: z.string().min(1),
    state: stateCode,
    name: z.string().min(1),
    official_water_id: z.string().min(1),
    type: waterType,
    url: z.string().url(),
    county: z.string().min(1).optional(),
    region: region.optional(),
    aliases: z.array(z.string()).optional(),
    geo: waterbodyGeoSchema.optional(),
    access_points: z.array(accessPointSchema).min(1).optional(),
    stocking: z.array(stockingRecordSchema).min(1).optional(),
    stocking_note: z.string().min(1).optional(),
    attractors: z.array(attractorSchema).min(1).optional(),
  })
  .strict();

export const waterbodyMapEntrySchema = z
  .object({
    id: z.string().min(1),
    geo: waterbodyGeoSchema.optional(),
    access_points: z.array(accessPointSchema).min(1).optional(),
    stocking: z.array(stockingRecordSchema).min(1).optional(),
    stocking_note: z.string().min(1).optional(),
    attractors: z.array(attractorSchema).min(1).optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.geo && !v.access_points && !v.stocking && !v.attractors) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "map entry needs geo, access_points, stocking, or attractors",
      });
    }
  });

export const waterbodyMapFileSchema = z
  .object({
    state: stateCode,
    waterbodies: z.array(waterbodyMapEntrySchema).min(1),
  })
  .strict();

export const TOP_LAKE_TIERS = ["A", "B"] as const;
export const topLakeTier = z.enum(TOP_LAKE_TIERS);

export const topLakeSchema = z
  .object({
    id: z.string().min(1),
    tier: topLakeTier,
    rationale: z.string().min(1),
    lake_name: z.string().min(1),
    ramp_names: z.array(z.string().min(1)).min(1),
    habitat_names: z.array(z.string().min(1)).optional(),
  })
  .strict();

export const topLakesFileSchema = z
  .object({
    state: stateCode,
    version: z.number().int().min(1),
    selected_at: isoDate,
    waterbodies: z.array(topLakeSchema).min(1),
  })
  .strict()
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.waterbodies.forEach((entry, index) => {
      if (seen.has(entry.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `duplicate top-lake id ${entry.id}`,
          path: ["waterbodies", index, "id"],
        });
      }
      seen.add(entry.id);
    });
  });

export const speciesSchema = z
  .object({
    id: z.string().min(1),
    common: z.string().min(1),
    scientific: z.string().optional(),
    aliases: z.array(z.string()).optional(),
    group: speciesGroup,
  })
  .strict();

export const stateSchema = z
  .object({
    code: stateCode,
    slug: z.string().regex(/^[a-z0-9-]+$/, "expected a lowercase url slug"),
    name: z.string().min(1),
    agency: z.string().min(1),
    agency_url: z.string().url(),
    effective: effectiveSchema,
    possession_multiplier: z.number().int().min(1).max(10).optional(),
    source_ids: z.array(z.string()).optional(),
  })
  .strict();

export const stateFileSchema = stateSchema;

export const statewideFileSchema = z
  .object({
    state: stateCode,
    snapshot: snapshotSchema.optional(),
    sets: z.array(regulationSetSchema),
  })
  .strict();

export const waterbodyIndexFileSchema = z
  .object({
    state: stateCode,
    waterbodies: z.array(waterbodyMetaSchema),
  })
  .strict();

export const pageNoteSchema = z
  .object({
    heading: z.string().min(1),
    category: z.string().min(1),
    text: z.string().min(1),
  })
  .strict();

export const waterbodyFileSchema = z
  .object({
    waterbody: waterbodyMetaSchema,
    snapshot: snapshotSchema.optional(),
    page_notes: z.array(pageNoteSchema).optional(),
    sets: z.array(regulationSetSchema),
  })
  .strict();

export const noticesFileSchema = z
  .object({
    state: stateCode,
    notices: z.array(noticeSchema),
  })
  .strict();

export const sourcesFileSchema = z
  .object({
    sources: z.array(sourceSchema),
  })
  .strict();

export const speciesFileSchema = z
  .object({
    species: z.array(speciesSchema),
  })
  .strict();

export const changelogEntrySchema = z
  .object({
    id: z.string().min(1),
    date: isoDate,
    state: stateCode.optional(),
    type: z.enum(["import", "correction", "rule-change", "structure"]),
    summary: z.string().min(1),
    status,
  })
  .strict();

export const changelogFileSchema = z
  .object({
    entries: z.array(changelogEntrySchema),
  })
  .strict();

export type Unit = z.infer<typeof unit>;
export type Scope = z.infer<typeof scope>;
export type Status = z.infer<typeof status>;
export type WaterType = z.infer<typeof waterType>;
export type SpeciesGroup = z.infer<typeof speciesGroup>;
export type Effective = z.infer<typeof effectiveSchema>;
export type Snapshot = z.infer<typeof snapshotSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type NoticeKind = z.infer<typeof noticeKind>;
export type NoticeWindow = z.infer<typeof noticeWindowSchema>;
export type Notice = z.infer<typeof noticeSchema>;
export type Size = z.infer<typeof sizeSchema>;
export type Bag = z.infer<typeof bagSchema>;
export type Conditions = z.infer<typeof conditionsSchema>;
export type Variant = z.infer<typeof variantSchema>;
export type RegulationSet = z.infer<typeof regulationSetSchema>;
export type Verified = z.infer<typeof verifiedSchema>;
export type Coordinate = z.infer<typeof coordinateSchema>;
export type GeoBounds = z.infer<typeof geoBoundsSchema>;
export type WaterbodyGeo = z.infer<typeof waterbodyGeoSchema>;
export type AccessKind = z.infer<typeof accessKind>;
export type AccessPoint = z.infer<typeof accessPointSchema>;
export type StockingRecord = z.infer<typeof stockingRecordSchema>;
export type AttractorKind = z.infer<typeof attractorKind>;
export type Attractor = z.infer<typeof attractorSchema>;
export type WaterbodyMeta = z.infer<typeof waterbodyMetaSchema>;
export type WaterbodyMapEntry = z.infer<typeof waterbodyMapEntrySchema>;
export type WaterbodyMapFile = z.infer<typeof waterbodyMapFileSchema>;
export type TopLake = z.infer<typeof topLakeSchema>;
export type TopLakesFile = z.infer<typeof topLakesFileSchema>;
export type PageNote = z.infer<typeof pageNoteSchema>;
export type Species = z.infer<typeof speciesSchema>;
export type State = z.infer<typeof stateSchema>;
export type ChangelogEntry = z.infer<typeof changelogEntrySchema>;
export type StatewideFile = z.infer<typeof statewideFileSchema>;
export type WaterbodyIndexFile = z.infer<typeof waterbodyIndexFileSchema>;
export type WaterbodyFile = z.infer<typeof waterbodyFileSchema>;
