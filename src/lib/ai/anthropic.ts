import Anthropic from "@anthropic-ai/sdk";
import type { z } from "zod";
import { db } from "../db";
import { env } from "../env";
import { logger } from "../logger";
import { dailyCapMicros, reserveBudget, settleBudget, utcDay } from "./budget";
import { costMicros, worstCaseMicros, PRICE_VERSION, type AiTier } from "./pricing";

/**
 * Anthropic (Claude) client + the ONE metered entry point for model calls.
 *
 * Every call through `generateStructured`:
 *   1. picks the model for its tier (cheap models for bulk work),
 *   2. atomically reserves worst-case cost against the user's daily budget and
 *      records an AiAttempt row BEFORE dispatch (crash-auditable),
 *   3. uses native structured outputs (`output_config.format`) + explicit effort,
 *   4. treats `refusal` / `max_tokens` as incomplete (never as usable output),
 *   5. re-validates with Zod, then settles actual cost from `usage`.
 *
 * Notes: thinking is left at each model's default (adaptive on the 5.5 family);
 * sampling params are not sent. Do not append date suffixes to model IDs.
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

export interface StructuredCall<T> {
  userId: string;
  /** Short label for metering, e.g. "resume.analyze". */
  purpose: string;
  tier: AiTier;
  effort: "low" | "medium" | "high";
  system: string;
  prompt: string;
  /** JSON Schema in the structured-output subset (additionalProperties: false, explicit required). */
  jsonSchema: Record<string, unknown>;
  /** Zod schema the parsed output must satisfy (defense in depth). */
  schema: z.ZodType<T>;
  /** Caps billable output INCLUDING thinking. Keep under ~16K for non-streaming calls. */
  maxTokens: number;
  /** Reject oversized input instead of silently truncating it. */
  maxInputChars?: number;
  /** WorkflowStep this call belongs to, for traceability. */
  stepId?: string;
}

export interface StructuredResult<T> {
  data: T;
  model: string;
  attemptId: string;
  costMicros: number;
}

export async function generateStructured<T>(call: StructuredCall<T>): Promise<StructuredResult<T>> {
  const model = modelForTier(call.tier);
  const inputChars = call.system.length + call.prompt.length + JSON.stringify(call.jsonSchema).length;

  if (call.maxInputChars && call.prompt.length > call.maxInputChars) {
    throw new AiOutputError(`Input too long (${call.prompt.length} chars, max ${call.maxInputChars}).`);
  }

  // 1–2. Reserve worst case and record the attempt atomically.
  const day = utcDay();
  const reservedMicros = worstCaseMicros(model, inputChars, call.maxTokens);
  const capMicros = await dailyCapMicros(call.userId);

  const attempt = await db.$transaction(async (tx) => {
    await reserveBudget(tx, { userId: call.userId, day, capMicros, micros: reservedMicros });
    return tx.aiAttempt.create({
      data: {
        userId: call.userId,
        stepId: call.stepId,
        purpose: call.purpose,
        model,
        effort: call.effort,
        reservedMicros,
        priceVersion: PRICE_VERSION,
      },
      select: { id: true },
    });
  });

  const finish = (
    data: Parameters<typeof db.aiAttempt.update>[0]["data"],
    actualMicros: number | null,
  ) =>
    db.$transaction([
      db.aiAttempt.update({ where: { id: attempt.id }, data: { ...data, completedAt: new Date() } }),
      // null = spend unknown: keep the reservation until reconciled.
      ...(actualMicros === null
        ? []
        : [settleBudget({ userId: call.userId, day, reservedMicros, actualMicros })]),
    ]);

  // 3. Call the model.
  let message: Anthropic.Message;
  try {
    message = await anthropic.messages.create({
      model,
      max_tokens: call.maxTokens,
      system: call.system,
      messages: [{ role: "user", content: call.prompt }],
      output_config: {
        effort: call.effort,
        format: { type: "json_schema", schema: call.jsonSchema },
      },
    });
  } catch (err) {
    // An APIError with a status means the provider answered and rejected the
    // request (not billed). No status = connection lost; spend is unknown.
    const answered = err instanceof Anthropic.APIError && typeof err.status === "number";
    const error = err instanceof Error ? err.message : String(err);
    await finish({ status: answered ? "FAILED" : "UNKNOWN", error }, answered ? 0 : null);
    logger.error("AI call failed", { purpose: call.purpose, model, attemptId: attempt.id, error });
    throw err;
  }

  // 5a. Meter actual usage.
  const usage = {
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
  };
  const cost = costMicros(model, usage);
  const metered = {
    ...usage,
    costMicros: cost,
    stopReason: message.stop_reason,
    providerMessageId: message.id,
  };

  // 4. Refusal / truncation are billed but never usable.
  if (message.stop_reason === "refusal" || message.stop_reason === "max_tokens") {
    await finish({ ...metered, status: "INCOMPLETE" }, cost);
    logger.warn("AI call incomplete", { purpose: call.purpose, stopReason: message.stop_reason });
    throw new AiIncompleteError(message.stop_reason);
  }

  // 5b. Parse + validate.
  const text = message.content.find((b) => b.type === "text");
  let parsed: unknown;
  try {
    if (!text || text.type !== "text") throw new Error("No text content in response");
    parsed = JSON.parse(text.text);
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    await finish({ ...metered, status: "INVALID_OUTPUT", error }, cost);
    throw new AiOutputError(`AI returned malformed output: ${error}`);
  }

  const result = call.schema.safeParse(parsed);
  if (!result.success) {
    const error = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    await finish({ ...metered, status: "INVALID_OUTPUT", error }, cost);
    throw new AiOutputError(`AI output failed validation: ${error}`);
  }

  await finish({ ...metered, status: "SUCCEEDED" }, cost);
  logger.info("AI call succeeded", {
    purpose: call.purpose,
    model,
    costUsd: cost / 1_000_000,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
  });

  return { data: result.data, model, attemptId: attempt.id, costMicros: cost };
}
