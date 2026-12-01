import Anthropic from "@anthropic-ai/sdk";
import { BudgetExceededError } from "./budget";
import { StepInProgressError } from "../workflow";
import { RateLimitError } from "../rate-limit";
import { UpgradeRequiredError } from "@/modules/plans/entitlements";

/**
 * Turn any error from the AI pipeline into a message that is safe to show a
 * user plus an HTTP status. Provider errors carry raw JSON and are never shown.
 */
export function toUserError(err: unknown): { message: string; status: number } {
  if (err instanceof Anthropic.APIError) {
    const devHint =
      process.env.NODE_ENV !== "production" && err instanceof Anthropic.AuthenticationError
        ? ' (Developer: ANTHROPIC_API_KEY in .env is missing or invalid, or set AI_MODE="mock".)'
        : "";
    return {
      message: `AI analysis is unavailable right now. Please try again later.${devHint}`,
      status: 502,
    };
  }
  if (err instanceof BudgetExceededError) return { message: err.message, status: 429 };
  if (err instanceof StepInProgressError) return { message: err.message, status: 409 };
  if (err instanceof RateLimitError) return { message: err.message, status: 429 };
  if (err instanceof UpgradeRequiredError) return { message: err.message, status: 402 };
  return {
    message: err instanceof Error ? err.message : "Something went wrong.",
    status: 400,
  };
}
