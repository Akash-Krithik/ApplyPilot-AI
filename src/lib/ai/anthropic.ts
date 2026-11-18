import Anthropic from "@anthropic-ai/sdk";
import { env } from "../env";

/**
 * Anthropic (Claude) client singleton.
 *
 * All AI features (resume analysis, tailoring, skill extraction) route through
 * this module so we have one place to set the model, defaults, and future
 * concerns like prompt caching, retries, and observability.
 *
 * SDK usage notes (kept current with the Claude API):
 *  - Model: claude-opus-4-8 (set via ANTHROPIC_MODEL). Do not append date suffixes.
 *  - Thinking: use adaptive thinking `{ type: "adaptive" }` for non-trivial reasoning.
 *  - Sampling params (temperature/top_p/top_k) are NOT supported on Opus 4.8 — omit them.
 *  - Structured extraction: use `output_config.format` (json_schema), not prompt prefills.
 *  - Long outputs: stream and call `.finalMessage()` to avoid HTTP timeouts.
 */
const globalForAnthropic = globalThis as unknown as { anthropic?: Anthropic };

export const anthropic =
  globalForAnthropic.anthropic ??
  new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
  });

if (env.NODE_ENV !== "production") {
  globalForAnthropic.anthropic = anthropic;
}

export const CLAUDE_MODEL = env.ANTHROPIC_MODEL;

/**
 * Run a single structured-output completion: Claude returns JSON validated
 * against `schema`. Used by the resume analyzer and matcher.
 *
 * Pass a JSON Schema (the same shape Zod's schema compiles to). We keep this
 * generic so feature modules own their own schemas/types.
 */
export async function completeStructured(params: {
  system?: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  adaptiveThinking?: boolean;
}): Promise<unknown> {
  const message = await anthropic.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: params.maxTokens ?? 8000,
    ...(params.adaptiveThinking ? { thinking: { type: "adaptive" as const } } : {}),
    ...(params.system ? { system: params.system } : {}),
    output_config: { format: { type: "json_schema", schema: params.schema } },
    messages: [{ role: "user", content: params.prompt }],
  });

  // With output_config.format, the first text block is the validated JSON.
  const block = message.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("Claude returned no text content for structured output");
  }
  return JSON.parse(block.text);
}
