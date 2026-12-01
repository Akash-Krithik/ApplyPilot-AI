import { z } from "zod";

/**
 * Fail-fast environment validation.
 *
 * Import `env` anywhere instead of reading `process.env` directly. If a required
 * variable is missing or malformed, the app throws at boot with a clear message
 * rather than failing mysteriously at runtime.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),

  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),

  AUTH_SECRET: z.string().min(16, "AUTH_SECRET must be at least 16 chars"),
  AUTH_GOOGLE_ID: z.string().optional(),
  AUTH_GOOGLE_SECRET: z.string().optional(),
  // Google OAuth client for "Apply by email" (gmail.send scope only).
  // Optional: falls back to AUTH_GOOGLE_ID/SECRET when unset.
  GMAIL_CLIENT_ID: z.string().optional(),
  GMAIL_CLIENT_SECRET: z.string().optional(),
  // Max application emails a user can send per day.
  EMAIL_APPLY_DAILY_LIMIT: z.coerce.number().int().min(0).default(20),

  // ── Plans (see src/modules/plans/entitlements.ts) ──
  // Comma-separated emails that always get VIP_PLUS (e.g. the owner).
  OWNER_EMAILS: z.string().default(""),
  FREE_MONTHLY_APPLICATIONS: z.coerce.number().int().min(0).default(20),
  FREE_MONTHLY_TAILORS: z.coerce.number().int().min(0).default(20),
  AI_DAILY_BUDGET_USD_VIP: z.coerce.number().min(0).default(5),
  AI_DAILY_BUDGET_USD_VIP_PLUS: z.coerce.number().min(0).default(20),
  // VIP users pay their own AI usage x this factor (1 = exactly at cost).
  VIP_USAGE_MARKUP: z.coerce.number().min(1).default(1),
  // In-app assistant messages per user per day.
  CHAT_DAILY_MESSAGES: z.coerce.number().int().min(0).default(100),

  // ── WhatsApp Cloud API (optional; the assistant also works in-app) ──
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_APP_SECRET: z.string().optional(), // verifies webhook signatures
  WHATSAPP_VERIFY_TOKEN: z.string().optional(), // webhook setup handshake
  WHATSAPP_BUSINESS_NUMBER: z.string().optional(), // digits, for wa.me links
  WHATSAPP_GRAPH_VERSION: z.string().default("v23.0"),
  // Meta gives 1,000 free service replies per number per month (since Oct 2026
  // replies beyond that are billed). Stay under it with a safety margin.
  WHATSAPP_MONTHLY_REPLY_CAP: z.coerce.number().int().min(0).default(950),
  WHATSAPP_USER_DAILY_REPLY_CAP: z.coerce.number().int().min(0).default(30),

  ANTHROPIC_API_KEY: z.string().startsWith("sk-ant-", "Expected an Anthropic API key"),
  // Model per tier (see src/lib/ai/pricing.ts). Cheap models do the bulk work;
  // the "deep" tier is kept out of the daily path.
  AI_MODEL_FAST: z.string().default("claude-haiku-5-5"),
  AI_MODEL_WRITER: z.string().default("claude-sonnet-5-5"),
  AI_MODEL_DEEP: z.string().default("claude-opus-5-5"),
  // "live" calls Claude; "mock" returns a deterministic sample analysis so the
  // pipeline/UI can be tested without API charges.
  AI_MODE: z.enum(["live", "mock"]).default("live"),
  // Hard daily AI spend cap per user, in USD, by plan.
  AI_DAILY_BUDGET_USD_FREE: z.coerce.number().min(0).default(0.25),
  AI_DAILY_BUDGET_USD_PRO: z.coerce.number().min(0).default(1),

  // Object storage for uploaded resume files (local disk in dev).
  STORAGE_DIR: z.string().default(".uploads"),

  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_ID_PRO: z.string().optional(),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().optional(),

  SKILL_MATCH_THRESHOLD: z.coerce.number().min(0).max(100).default(40),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  // Allow builds/CI (where real secrets are absent) to skip strict validation.
  // e.g. `SKIP_ENV_VALIDATION=1 next build`. Never set this at runtime.
  if (process.env.SKIP_ENV_VALIDATION) {
    return process.env as unknown as Env;
  }

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`❌ Invalid environment variables:\n${issues}`);
  }
  return parsed.data;
}

export const env = loadEnv();
