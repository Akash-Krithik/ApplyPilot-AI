import { Queue, Worker } from "bullmq";
import { db } from "@/lib/db";
import { logger } from "@/lib/logger";
import { redisConnection } from "@/modules/applications/autoapply/autoapply.queue";
import { discoverJobs } from "./discovery.service";
import { notifyNewJobs } from "@/modules/whatsapp/whatsapp.service";

/**
 * Nightly auto-find (standalone process — run via `npm run worker:discovery`).
 *
 * Every day at DISCOVERY_CRON (default 06:00 server time) it runs discovery for
 * each user who turned on "Find jobs automatically" and follows at least one
 * board. Jobs are found, scored and prepared; nothing is submitted.
 */
const QUEUE = "discovery";
const CRON = process.env.DISCOVERY_CRON ?? "0 6 * * *";

async function runAll() {
  const users = await db.autoApplyPreference.findMany({
    where: { enabled: true, user: { jobSources: { some: { enabled: true } } } },
    select: { userId: true },
  });
  logger.info("Nightly discovery starting", { users: users.length });
  for (const { userId } of users) {
    try {
      const report = await discoverJobs(userId);
      // Free WhatsApp heads-up only if the user messaged us in the last 24h.
      await notifyNewJobs(userId, report.eligible);
    } catch (err) {
      logger.error("Discovery failed for user", { userId, error: String(err) });
    }
  }
}

async function main() {
  const queue = new Queue(QUEUE, { connection: redisConnection });
  // Idempotent: re-registering the same scheduler id just updates it.
  await queue.upsertJobScheduler("nightly-discovery", { pattern: CRON }, { name: "run-all" });

  const worker = new Worker(QUEUE, runAll, { connection: redisConnection, concurrency: 1 });
  worker.on("failed", (_job, err) => logger.error("Discovery job failed", { error: err.message }));
  logger.info("Discovery worker ready", { cron: CRON });

  const shutdown = async () => {
    await worker.close();
    await queue.close();
    await db.$disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void main();
