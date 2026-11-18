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
 * Run a single completion that returns JSON matching `schema`, then parse it.
 * Used by the resume analyzer and matcher.
 *
 * The caller re-validates the parsed object with Zod (defense in depth), so this
 * helper only needs to coax valid JSON out of the model and extract it.
 *
 * NOTE: We instruct-and-parse rather than using the newer native structured
 * outputs API (`output_config.format` / `messages.parse`) because those require
 * a newer @anthropic-ai/sdk. When we bump the SDK (see docs/ROADMAP.md — M2),
 * switch this to native structured outputs for hard schema guarantees.
 */
export async function completeStructured(params: {
  system?: string;
  prompt: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
  adaptiveThinking?: boolean;
}): Promise<unknown> {
  const schemaInstruction = `You MUST respond with a single JSON object that conforms exactly to this JSON Schema. Output ONLY the JSON — no markdown fences, no prose.\n\nJSON Schema:\n${JSON.stringify(params.schema)}`;
  const system = params.system
    ? `${params.system}\n\n${schemaInstruction}`
    : schemaInstruction;

  const message = await anthropic.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: params.maxTokens ?? 8000,
    ...(params.adaptiveThinking ? { thinking: { type: "adaptive" as const } } : {}),
    system,
    messages: [{ role: "user", content: params.prompt }],
  });

  const block = message.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("Claude returned no text content for structured output");
  }
  return JSON.parse(extractJson(block.text));
}

/** Pull the JSON object out of a model response, tolerating stray fences/prose. */
function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = (fenced?.[1] ?? text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("No JSON object found in model response");
  }
  return candidate.slice(start, end + 1);
}
