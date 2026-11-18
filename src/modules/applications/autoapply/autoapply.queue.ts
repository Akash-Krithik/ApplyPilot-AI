import { Queue } from "bullmq";
import IORedis from "ioredis";
import { env } from "@/lib/env";

/**
 * BullMQ queue for auto-apply jobs.
 *
 * The web app enqueues one job per (user, jobTarget) to apply for; the worker
 * (autoapply.worker.ts) processes them out-of-band. Keeping this in its own
 * module means both the enqueuer (Next.js) and the worker (standalone process)
 * share the same connection + queue name.
 */
export const AUTOAPPLY_QUEUE = "autoapply";

export interface AutoApplyJobData {
  userId: string;
  resumeId: string;
  jobTargetId: string;
  portal: string;
}

// BullMQ requires maxRetriesPerRequest: null on the ioredis connection.
export const redisConnection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

export const autoApplyQueue = new Queue<AutoApplyJobData>(AUTOAPPLY_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 5_000 },
    removeOnComplete: { age: 60 * 60 * 24 }, // keep 24h for audit
    removeOnFail: { age: 60 * 60 * 24 * 7 }, // keep failures 7d
  },
});

export async function enqueueAutoApply(data: AutoApplyJobData) {
  return autoApplyQueue.add("apply", data, {
    jobId: `${data.userId}:${data.jobTargetId}`, // dedupe per user+job
  });
}
