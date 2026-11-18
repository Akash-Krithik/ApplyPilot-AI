import { PrismaClient } from "@prisma/client";

/**
 * Minimal seed for local development.
 * Run with: npm run db:seed
 */
const db = new PrismaClient();

async function main() {
  const user = await db.user.upsert({
    where: { email: "demo@applypilot.ai" },
    update: {},
    create: { email: "demo@applypilot.ai", name: "Demo User" },
  });

  await db.subscription.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id, plan: "FREE", status: "ACTIVE" },
  });

  await db.jobTarget.create({
    data: {
      userId: user.id,
      title: "Full-Stack Engineer",
      company: "Acme Corp",
      location: "Remote",
      requiredSkills: ["typescript", "react", "node", "postgres", "aws"],
      sourcePortal: "INTERNAL",
    },
  });

  console.log(`Seeded user ${user.email}`);
}

main()
  .then(() => db.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await db.$disconnect();
    process.exit(1);
  });
