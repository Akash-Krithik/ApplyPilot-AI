import { z } from "zod";

/** What the writer model returns. */
export const tailorOutputSchema = z.object({
  summary: z.string(),
  skillsToHighlight: z.array(z.string()),
  bullets: z.array(
    z.object({
      original: z.string(), // exact bullet text copied from the resume
      rewritten: z.string(),
      requirement: z.string(), // which job requirement it now speaks to ("" if none)
    }),
  ),
});
export type TailorOutput = z.infer<typeof tailorOutputSchema>;

export const tailorOutputJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    skillsToHighlight: { type: "array", items: { type: "string" } },
    bullets: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          original: { type: "string" },
          rewritten: { type: "string" },
          requirement: { type: "string" },
        },
        required: ["original", "rewritten", "requirement"],
      },
    },
  },
  required: ["summary", "skillsToHighlight", "bullets"],
} as const;

/** One proposed change to a resume bullet, after verification. */
export const patchSchema = z.object({
  id: z.string(),
  original: z.string(),
  rewritten: z.string(),
  requirement: z.string(),
  // changed = passed checks; reverted = failed a check, original kept; same = no wording change
  status: z.enum(["changed", "reverted", "same"]),
  reason: z.string(),
  accepted: z.boolean(), // user can restore the original per bullet
});
export type Patch = z.infer<typeof patchSchema>;

/** Fact-check verdicts from the cheap model. */
export const entailmentSchema = z.object({
  verdicts: z.array(z.object({ id: z.string(), supported: z.boolean(), reason: z.string() })),
});
export const entailmentJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    verdicts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { id: { type: "string" }, supported: { type: "boolean" }, reason: { type: "string" } },
        required: ["id", "supported", "reason"],
      },
    },
  },
  required: ["verdicts"],
} as const;
