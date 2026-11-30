-- CreateEnum
CREATE TYPE "JobOrigin" AS ENUM ('MANUAL', 'DISCOVERED');

-- CreateEnum
CREATE TYPE "JobProvider" AS ENUM ('GREENHOUSE', 'LEVER', 'ASHBY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Portal" ADD VALUE 'GREENHOUSE';
ALTER TYPE "Portal" ADD VALUE 'LEVER';
ALTER TYPE "Portal" ADD VALUE 'ASHBY';
ALTER TYPE "Portal" ADD VALUE 'EMAIL';

-- AlterTable
ALTER TABLE "job_targets" ADD COLUMN     "applyEmail" TEXT,
ADD COLUMN     "applyUrl" TEXT,
ADD COLUMN     "externalId" TEXT,
ADD COLUMN     "origin" "JobOrigin" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN     "postedAt" TIMESTAMP(3),
ADD COLUMN     "sourceId" TEXT;

-- CreateTable
CREATE TABLE "job_sources" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "JobProvider" NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastFetchedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "lastJobCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "job_sources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_sources_userId_provider_slug_key" ON "job_sources"("userId", "provider", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "job_targets_userId_sourceId_externalId_key" ON "job_targets"("userId", "sourceId", "externalId");

-- AddForeignKey
ALTER TABLE "job_targets" ADD CONSTRAINT "job_targets_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "job_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_sources" ADD CONSTRAINT "job_sources_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

