import { z } from "zod";

/**
 * Canonical shapes for resume analysis. These Zod schemas are the single source
 * of truth: we derive TS types from them AND feed their JSON Schema form to
 * Claude's structured-output API so the model's output is validated end-to-end.
 */

export const skillSchema = z.object({
  skill: z.string(),
  category: z.enum(["language", "framework", "tool", "platform", "soft", "other"]),
  evidence: z.string().optional(),
});
export type ExtractedSkill = z.infer<typeof skillSchema>;

export const resumeAnalysisSchema = z.object({
  summary: z.string().describe("2-3 sentence professional summary of the candidate"),
  seniority: z.enum(["intern", "junior", "mid", "senior", "lead", "principal"]),
  yearsExperience: z.number().min(0).max(60),
  skills: z.array(skillSchema),
  suggestedRoles: z
    .array(z.string())
    .describe("Job titles this candidate is a strong fit for"),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()).describe("Skill/experience gaps to address"),
});
export type ResumeAnalysisResult = z.infer<typeof resumeAnalysisSchema>;

/**
 * JSON Schema form handed to Claude's `output_config.format`. We build it by
 * hand (rather than z.toJSONSchema) to stay within the structured-output subset:
 * every object needs `additionalProperties: false` and explicit `required`.
 */
export const resumeAnalysisJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    seniority: {
      type: "string",
      enum: ["intern", "junior", "mid", "senior", "lead", "principal"],
    },
    yearsExperience: { type: "number" },
    skills: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          skill: { type: "string" },
          category: {
            type: "string",
            enum: ["language", "framework", "tool", "platform", "soft", "other"],
          },
          evidence: { type: "string" },
        },
        required: ["skill", "category"],
      },
    },
    suggestedRoles: { type: "array", items: { type: "string" } },
    strengths: { type: "array", items: { type: "string" } },
    gaps: { type: "array", items: { type: "string" } },
  },
  required: [
    "summary",
    "seniority",
    "yearsExperience",
    "skills",
    "suggestedRoles",
    "strengths",
    "gaps",
  ],
} as const;
