import type { ApplicationStatus } from "@prisma/client";

/** Statuses that mean "the user has applied" (including later outcomes). */
export const APPLIED_STATUSES: ApplicationStatus[] = ["SUBMITTED", "INTERVIEW", "OFFER", "REJECTED", "WITHDRAWN"];
