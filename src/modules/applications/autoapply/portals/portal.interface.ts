/**
 * Portal adapter contract.
 *
 * Every job portal (Naukri, LinkedIn, Indeed, an internal board, ...) is
 * integrated as an adapter implementing this interface. This keeps the
 * auto-apply worker portal-agnostic and lets us add/remove portals without
 * touching the queue or scheduler.
 *
 * ⚠️ COMPLIANCE: Automating submissions on third-party portals may violate
 * their Terms of Service. Each adapter MUST declare its integration mode and
 * the worker MUST honor it:
 *   - "official_api": portal provides a sanctioned API/partner program.
 *   - "assisted":     we prepare the application; a human confirms & submits.
 *   - "automated":    fully automated submission (only enable where allowed).
 * Default new adapters to "assisted".
 */

export type IntegrationMode = "official_api" | "assisted" | "automated";

export interface ApplyContext {
  applicationId: string;
  userId: string;
  /** Tailored resume content (markdown) to submit. */
  resumeContent: string;
  /** The job we're applying to. */
  job: {
    externalUrl?: string | null;
    title: string;
    company?: string | null;
  };
  /** Answers to common screening questions, if collected. */
  answers?: Record<string, string>;
}

export type ApplyOutcome =
  | { status: "submitted"; externalRef?: string }
  | { status: "awaiting_user"; reason: string; handoffUrl?: string }
  | { status: "failed"; reason: string };

export interface PortalAdapter {
  readonly portal: string; // matches Prisma `Portal` enum value
  readonly mode: IntegrationMode;

  /** Whether this adapter is ready to use (creds configured, etc.). */
  isEnabled(): boolean;

  /** Attempt (or prepare) an application. Never throws for expected failures —
   *  returns a typed outcome instead so the worker can record an audit trail. */
  apply(ctx: ApplyContext): Promise<ApplyOutcome>;
}
