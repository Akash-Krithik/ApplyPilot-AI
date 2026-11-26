/**
 * Model tiers and cost math — pure, no env/DB, so it is unit-testable.
 *
 * All money is integer MICRO-DOLLARS (1 USD = 1_000_000) to avoid float drift
 * when summing many small calls.
 */

/** Which kind of work a call does. Each tier maps to a model via env. */
export type AiTier =
  | "fast" //   extraction, classification, ranking, fact-checks  (Haiku)
  | "writer" // resume / bullet rewriting                          (Sonnet)
  | "deep"; //  rare hard reasoning; not used in the daily path    (Opus)

export const DEFAULT_MODEL_BY_TIER: Record<AiTier, string> = {
  fast: "claude-haiku-5-5",
  writer: "claude-sonnet-5-5",
  deep: "claude-opus-5-5",
};

/** Bump when the table below changes; stored on every AiAttempt. */
export const PRICE_VERSION = "2026-11";

/** USD per 1M tokens. Cache write = 5-minute TTL rate. */
interface ModelPrice {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
  /** Optional long-prompt tier (Haiku 5.5 charges more above 100K input tokens). */
  longPrompt?: { aboveInputTokens: number; input: number; output: number };
}

const PRICES: Record<string, ModelPrice> = {
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheWrite: 0.125,
    cacheRead: 0.01,
    longPrompt: { aboveInputTokens: 100_000, input: 0.5, output: 2.5 },
  },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
  "claude-opus-5-5": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  "claude-opus-4-8": { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
};

/**
 * Unknown models are priced at the most expensive known rate so budgets fail
 * safe (over-reserve) rather than letting an unpriced model run unmetered.
 */
const FALLBACK_PRICE: ModelPrice = Object.values(PRICES).reduce((a, b) =>
  b.output > a.output ? b : a,
);

export function priceFor(model: string): ModelPrice {
  return PRICES[model] ?? FALLBACK_PRICE;
}

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens?: number;
  cacheReadTokens?: number;
}

/** Actual cost of a completed call, in micro-dollars (rounded up). */
export function costMicros(model: string, u: TokenUsage): number {
  const p = priceFor(model);
  const totalInput = u.inputTokens + (u.cacheWriteTokens ?? 0) + (u.cacheReadTokens ?? 0);
  const long = p.longPrompt && totalInput > p.longPrompt.aboveInputTokens ? p.longPrompt : null;
  const inRate = long?.input ?? p.input;
  const outRate = long?.output ?? p.output;

  // tokens × ($ per 1M tokens) = micro-dollars, conveniently.
  const micros =
    u.inputTokens * inRate +
    u.outputTokens * outRate +
    (u.cacheWriteTokens ?? 0) * p.cacheWrite +
    (u.cacheReadTokens ?? 0) * p.cacheRead;
  return Math.ceil(micros);
}

/**
 * Rough token estimate from characters. Deliberately pessimistic (~3 chars per
 * token; English is usually ~4) because it feeds worst-case budget reservations.
 */
export function estimateTokens(chars: number): number {
  return Math.ceil(chars / 3);
}

/**
 * Worst-case cost of a call before it runs: estimated input plus the full
 * `max_tokens` of output (which includes any thinking tokens).
 */
export function worstCaseMicros(model: string, inputChars: number, maxTokens: number): number {
  return costMicros(model, {
    inputTokens: estimateTokens(inputChars),
    outputTokens: maxTokens,
  });
}

export function microsToUsd(micros: number): number {
  return micros / 1_000_000;
}
