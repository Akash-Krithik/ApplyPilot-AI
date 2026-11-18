import type {
  ApplyContext,
  ApplyOutcome,
  PortalAdapter,
} from "./portal.interface";

/**
 * Naukri adapter — STUB.
 *
 * Naukri has no public "apply on behalf of user" API, and automating its web
 * flow violates its Terms of Service. We therefore default this adapter to
 * "assisted" mode: ApplyPilot prepares the tailored application and hands the
 * user a deep link to review and submit themselves.
 *
 * A future "official_api" implementation would go live only under a sanctioned
 * partner/employer integration.
 */
export class NaukriAdapter implements PortalAdapter {
  readonly portal = "NAUKRI";
  readonly mode = "assisted" as const;

  isEnabled(): boolean {
    // Assisted mode needs no credentials; always available.
    return true;
  }

  async apply(ctx: ApplyContext): Promise<ApplyOutcome> {
    // Assisted flow: we don't submit. We surface a handoff link so the user
    // completes the application with our tailored resume in hand.
    return {
      status: "awaiting_user",
      reason:
        "Naukri requires the candidate to submit. Review the tailored resume and apply via the link.",
      handoffUrl: ctx.job.externalUrl ?? "https://www.naukri.com/",
    };
  }
}

export const naukriAdapter = new NaukriAdapter();
