import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";

/**
 * Checkpointed workflow steps.
 *
 * `runStep` gives a unit of work a stable logical key. If that step already
 * SUCCEEDED with the same input hash, its stored output is returned without
 * re-running (no second model bill). A RUNNING step holds a lease so two
 * workers cannot execute it at once; an expired lease can be reclaimed after
 * a crash.
 */

export class StepInProgressError extends Error {
  constructor(stepKey: string) {
    super(`Step "${stepKey}" is already running. Try again shortly.`);
    this.name = "StepInProgressError";
  }
}

export function sha256(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

const DEFAULT_LEASE_MS = 5 * 60 * 1000;

export async function runStep<T>(
  p: { userId: string; stepKey: string; inputHash: string; leaseMs?: number },
  fn: (stepId: string) => Promise<T>,
): Promise<{ output: T; replayed: boolean }> {
  const leaseUntil = () => new Date(Date.now() + (p.leaseMs ?? DEFAULT_LEASE_MS));
  const where = { userId_stepKey: { userId: p.userId, stepKey: p.stepKey } };

  const existing = await db.workflowStep.findUnique({ where });

  if (existing?.status === "SUCCEEDED" && existing.inputHash === p.inputHash) {
    return { output: existing.output as T, replayed: true };
  }

  // Claim the step.
  let stepId: string;
  if (!existing) {
    try {
      const created = await db.workflowStep.create({
        data: {
          userId: p.userId,
          stepKey: p.stepKey,
          inputHash: p.inputHash,
          status: "RUNNING",
          leaseUntil: leaseUntil(),
        },
        select: { id: true },
      });
      stepId = created.id;
    } catch (err) {
      // Another worker created it first.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new StepInProgressError(p.stepKey);
      }
      throw err;
    }
  } else {
    // Conditional update = atomic claim: only if not running, or lease expired.
    const claimed = await db.workflowStep.updateMany({
      where: {
        id: existing.id,
        OR: [{ status: { not: "RUNNING" } }, { leaseUntil: { lt: new Date() } }],
      },
      data: {
        status: "RUNNING",
        inputHash: p.inputHash,
        leaseUntil: leaseUntil(),
        error: null,
        attempts: { increment: 1 },
      },
    });
    if (claimed.count === 0) throw new StepInProgressError(p.stepKey);
    stepId = existing.id;
  }

  try {
    const output = await fn(stepId);
    await db.workflowStep.update({
      where: { id: stepId },
      data: {
        status: "SUCCEEDED",
        output: output as Prisma.InputJsonValue,
        leaseUntil: null,
      },
    });
    return { output, replayed: false };
  } catch (err) {
    await db.workflowStep.update({
      where: { id: stepId },
      data: {
        status: "FAILED",
        error: err instanceof Error ? err.message : String(err),
        leaseUntil: null,
      },
    });
    throw err;
  }
}
