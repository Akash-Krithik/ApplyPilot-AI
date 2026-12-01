import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { db } from "../db";
import { env } from "../env";
import { logger } from "../logger";
import { dailyCapMicros, reserveBudget, settleBudget, utcDay } from "./budget";
import { costMicros, worstCaseMicros, PRICE_VERSION, type AiTier } from "./pricing";

/**
 * Anthropic (Claude) client + the metered entry points for ALL model calls.
 *
 * Every call through `meteredCreate` (and the helpers built on it):
 *   1. picks the model for its tier (cheap models for bulk work),
 *   2. atomically reserves worst-case cost against the user's daily budget and
 *      records an AiAttempt row BEFORE dispatch (crash-auditable),
 *   3. sends explicit effort; thinking stays at each model's default,
 *   4. settles actual cost from `usage` (refusal / max_tokens are billed but
 *      flagged INCOMPLETE).
 * Do not append date suffixes to model IDs.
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

export function modelForTier(tier: AiTier): string {
  switch (tier) {
    case "fast":
      return env.AI_MODEL_FAST;
    case "writer":
      return env.AI_MODEL_WRITER;
    case "deep":
      return env.AI_MODEL_DEEP;
  }
}

/** The model returned no usable answer (refusal or ran out of tokens). Billed. */
export class AiIncompleteError extends Error {
  constructor(public readonly stopReason: string) {
    super(
      stopReason === "refusal"
        ? "The AI declined to process this request."
        : "The AI response was cut off before it finished.",
    );
    this.name = "AiIncompleteError";
  }
}

/** The model answered but the output failed validation. Billed. */
export class AiOutputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiOutputError";
  }
}

type Effort = "low" | "medium" | "high";

export interface MeteredRequest {
  userId: string;
  purpose: string; // short label for metering, e.g. "assistant.turn"
  tier: AiTier;
  effort: Effort;
  maxTokens: number; // caps billable output INCLUDING thinking; keep < ~16K (non-streaming)
  stepId?: string;
  system: string;
  messages: Anthropic.MessageParam[];
  tools?: Anthropic.Tool[];
  outputFormat?: Record<string, unknown>; // JSON schema for structured output
}

/** One metered Messages API call. Does NOT throw on refusal/max_tokens: callers decide. */
export async function meteredCreate(req: MeteredRequest): Promise<{ message: Anthropic.Message; model: string; costMicros: number }> {
  const model = modelForTier(req.tier);
  const inputChars =
    req.system.length + JSON.stringify(req.messages).length + JSON.stringify(req.tools ?? []).length + JSON.stringify(req.outputFormat ?? {}).length;

  const day = utcDay();
  const reservedMicros = worstCaseMicros(model, inputChars, req.maxTokens);
  const capMicros = await dailyCapMicros(req.userId);

  const attempt = await db.$transaction(async (tx) => {
    await reserveBudget(tx, { userId: req.userId, day, capMicros, micros: reservedMicros });
    return tx.aiAttempt.create({
      data: {
        userId: req.userId,
        stepId: req.stepId,
        purpose: req.purpose,
        model,
        effort: req.effort,
        reservedMicros,
        priceVersion: PRICE_VERSION,
      },
      select: { id: true },
    });
  });

  const finish = (data: Parameters<typeof db.aiAttempt.update>[0]["data"], actualMicros: number | null) =>
    db.$transaction([
      db.aiAttempt.update({ where: { id: attempt.id }, data: { ...data, completedAt: new Date() } }),
      // null = spend unknown: keep the reservation until reconciled.
      ...(actualMicros === null ? [] : [settleBudget({ userId: req.userId, day, reservedMicros, actualMicros })]),
    ]);

  let message: Anthropic.Message;
  try {
    message = await anthropic.messages.create({
      model,
      max_tokens: req.maxTokens,
      system: req.system,
      messages: req.messages,
      ...(req.tools?.length ? { tools: req.tools } : {}),
      output_config: {
        effort: req.effort,
        ...(req.outputFormat ? { format: { type: "json_schema" as const, schema: req.outputFormat } } : {}),
      },
    });
  } catch (err) {
    // An APIError with a status means the provider answered and rejected the
    // request (not billed). No status = connection lost; spend is unknown.
    const answered = err instanceof Anthropic.APIError && typeof err.status === "number";
    const error = err instanceof Error ? err.message : String(err);
    await finish({ status: answered ? "FAILED" : "UNKNOWN", error }, answered ? 0 : null);
    logger.error("AI call failed", { purpose: req.purpose, model, attemptId: attempt.id, error });
    throw err;
  }

  const usage = {
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
  };
  const cost = costMicros(model, usage);
  const incomplete = message.stop_reason === "refusal" || message.stop_reason === "max_tokens";
  await finish(
    { ...usage, costMicros: cost, stopReason: message.stop_reason, providerMessageId: message.id, status: incomplete ? "INCOMPLETE" : "SUCCEEDED" },
    cost,
  );
  if (incomplete) logger.warn("AI call incomplete", { purpose: req.purpose, stopReason: message.stop_reason });
  else logger.info("AI call succeeded", { purpose: req.purpose, model, costUsd: cost / 1_000_000 });
  return { message, model, costMicros: cost };
}

export interface StructuredCall<T> {
  userId: string;
  purpose: string;
  tier: AiTier;
  effort: Effort;
  system: string;
  prompt: string;
  /** JSON Schema in the structured-output subset (additionalProperties: false, explicit required). */
  jsonSchema: Record<string, unknown>;
  /** Zod schema the parsed output must satisfy (defense in depth). */
  schema: z.ZodType<T>;
  maxTokens: number;
  /** Reject oversized input instead of silently truncating it. */
  maxInputChars?: number;
  stepId?: string;
}

export interface StructuredResult<T> {
  data: T;
  model: string;
  attemptId?: string;
  costMicros: number;
}

/** Structured JSON output with Zod re-validation, built on meteredCreate. */
export async function generateStructured<T>(call: StructuredCall<T>): Promise<StructuredResult<T>> {
  if (call.maxInputChars && call.prompt.length > call.maxInputChars) {
    throw new AiOutputError(`Input too long (${call.prompt.length} chars, max ${call.maxInputChars}).`);
  }
  const { message, model, costMicros: cost } = await meteredCreate({
    userId: call.userId,
    purpose: call.purpose,
    tier: call.tier,
    effort: call.effort,
    maxTokens: call.maxTokens,
    stepId: call.stepId,
    system: call.system,
    messages: [{ role: "user", content: call.prompt }],
    outputFormat: call.jsonSchema,
  });

  if (message.stop_reason === "refusal" || message.stop_reason === "max_tokens") {
    throw new AiIncompleteError(message.stop_reason);
  }
  const text = message.content.find((b) => b.type === "text");
  let parsed: unknown;
  try {
    if (!text || text.type !== "text") throw new Error("No text content in response");
    parsed = JSON.parse(text.text);
  } catch (err) {
    throw new AiOutputError(`AI returned malformed output: ${err instanceof Error ? err.message : String(err)}`);
  }
  const result = call.schema.safeParse(parsed);
  if (!result.success) {
    const error = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new AiOutputError(`AI output failed validation: ${error}`);
  }
  return { data: result.data, model, costMicros: cost };
}
