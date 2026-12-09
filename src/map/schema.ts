import { z } from "zod";

export const stockingSpeciesMapSchema = z
  .object({
    species: z
      .array(
        z
          .object({
            tpwd: z.string().min(1),
            species_id: z.string().min(1),
          })
          .strict(),
      )
      .min(1),
  })
  .strict()
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.species.forEach((entry, index) => {
      if (seen.has(entry.tpwd)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `duplicate TPWD label ${entry.tpwd}`,
          path: ["species", index, "tpwd"],
        });
      }
      seen.add(entry.tpwd);
    });
  });

export type StockingSpeciesMap = z.infer<typeof stockingSpeciesMapSchema>;
