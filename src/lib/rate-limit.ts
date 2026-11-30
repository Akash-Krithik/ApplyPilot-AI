import Redis from "ioredis";
import { headers } from "next/headers";
import { env } from "./env";
import { logger } from "./logger";

/**
 * Fixed-window rate limiter on Redis (already used by BullMQ).
 * Fails OPEN if Redis is unreachable, so an infra hiccup never locks users
 * out; the AI daily budget still caps spend independently.
 */
const globalForRedis = globalThis as unknown as { rateLimitRedis?: Redis };

function client(): Redis {
  if (!globalForRedis.rateLimitRedis) {
    globalForRedis.rateLimitRedis = new Redis(env.REDIS_URL, {
      // Queue commands until connected, but give up fast so requests never hang.
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      commandTimeout: 1000,
    });
    globalForRedis.rateLimitRedis.on("error", () => {}); // logged per-call below
  }
  return globalForRedis.rateLimitRedis;
}

export class RateLimitError extends Error {
  constructor(public readonly retryAfterSec: number) {
    const mins = Math.ceil(retryAfterSec / 60);
    super(`Too many attempts. Please wait ${mins} minute${mins === 1 ? "" : "s"} and try again.`);
    this.name = "RateLimitError";
  }
}

/** Throw RateLimitError if `key` exceeded `limit` hits within `windowSec`. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<void> {
  const k = `rl:${key}`;
  let count: number;
  let ttl: number;
  try {
    const r = client();
    const res = await r.multi().incr(k).expire(k, windowSec, "NX").ttl(k).exec();
    count = Number(res?.[0]?.[1] ?? 0);
    ttl = Number(res?.[2]?.[1] ?? windowSec);
  } catch (err) {
    logger.warn("Rate limiter unavailable (allowing request)", { error: String(err) });
    return;
  }
  if (count > limit) throw new RateLimitError(ttl > 0 ? ttl : windowSec);
}

/** Best-effort client IP from proxy headers (for per-IP limits). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}
