import { env } from "./env";

type Level = "debug" | "info" | "warn" | "error";

const LEVEL_ORDER: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const MIN_LEVEL: Level = env.NODE_ENV === "production" ? "info" : "debug";

/**
 * Tiny structured logger. Emits single-line JSON in production (easy to ship to
 * a log aggregator) and human-readable output in development.
 *
 * Swap for pino/winston later without changing call sites — this is the seam.
 */
function log(level: Level, message: string, meta?: Record<string, unknown>) {
  if (LEVEL_ORDER[level] < LEVEL_ORDER[MIN_LEVEL]) return;

  if (env.NODE_ENV === "production") {
    console[level === "debug" ? "log" : level](
      JSON.stringify({ level, message, ...meta, ts: new Date().toISOString() }),
    );
  } else {
    const tag = { debug: "🔍", info: "ℹ️ ", warn: "⚠️ ", error: "❌" }[level];
    console[level === "debug" ? "log" : level](`${tag} ${message}`, meta ?? "");
  }
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => log("debug", msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => log("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => log("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => log("error", msg, meta),
};
