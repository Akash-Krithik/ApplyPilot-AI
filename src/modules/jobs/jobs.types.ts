import { z } from "zod";

/**
 * Structured requirements extracted from a job posting. Zod is the source of
 * truth; the JSON Schema below is the structured-output form sent to Claude.
 */

export const requirementGroupSchema = z.object({
  label: z.string().min(1), // "Java or Kotlin"
  anyOf: z.array(z.string().min(1)).min(1), // ["Java", "Kotlin"]
  quote: z.string(), // exact phrase from the posting that states this requirement
});
export type RequirementGroup = z.infer<typeof requirementGroupSchema>;

export const postingAnalysisSchema = z.object({
  title: z.string(),
  company: z.string(), // "" when not stated
  location: z.string(), // "" when not stated
  requiredGroups: z.array(requirementGroupSchema),
  preferredSkills: z.array(z.string()),
});
export type PostingAnalysis = z.infer<typeof postingAnalysisSchema>;

export const postingAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    title: { type: "string" },
    company: { type: "string" },
    location: { type: "string" },
    requiredGroups: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string" },
          anyOf: { type: "array", items: { type: "string" } },
          quote: { type: "string" },
        },
        required: ["label", "anyOf", "quote"],
      },
    },
    preferredSkills: { type: "array", items: { type: "string" } },
  },
  required: ["title", "company", "location", "requiredGroups", "preferredSkills"],
} as const;
