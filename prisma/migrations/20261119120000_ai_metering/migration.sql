-- CreateEnum
CREATE TYPE "AiAttemptStatus" AS ENUM ('RESERVED', 'SUCCEEDED', 'INCOMPLETE', 'INVALID_OUTPUT', 'FAILED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "WorkflowStepStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateTable
CREATE TABLE "ai_attempts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stepId" TEXT,
    "purpose" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "effort" TEXT,
    "status" "AiAttemptStatus" NOT NULL DEFAULT 'RESERVED',
    "reservedMicros" INTEGER NOT NULL,
    "costMicros" INTEGER,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "cacheReadTokens" INTEGER,
    "cacheWriteTokens" INTEGER,
    "stopReason" TEXT,
    "providerMessageId" TEXT,
    "priceVersion" TEXT NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "ai_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "daily_budgets" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "capMicros" INTEGER NOT NULL,
    "spentMicros" INTEGER NOT NULL DEFAULT 0,
    "reservedMicros" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_steps" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stepKey" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "status" "WorkflowStepStatus" NOT NULL DEFAULT 'RUNNING',
    "output" JSONB,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "leaseUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_steps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_attempts_userId_createdAt_idx" ON "ai_attempts"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "ai_attempts_status_idx" ON "ai_attempts"("status");

-- CreateIndex
CREATE UNIQUE INDEX "daily_budgets_userId_day_key" ON "daily_budgets"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_steps_userId_stepKey_key" ON "workflow_steps"("userId", "stepKey");

-- AddForeignKey
ALTER TABLE "ai_attempts" ADD CONSTRAINT "ai_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_attempts" ADD CONSTRAINT "ai_attempts_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "workflow_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "daily_budgets" ADD CONSTRAINT "daily_budgets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

