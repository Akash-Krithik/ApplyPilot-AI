-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ApplicationStatus" ADD VALUE 'INTERVIEW';
ALTER TYPE "ApplicationStatus" ADD VALUE 'OFFER';
ALTER TYPE "ApplicationStatus" ADD VALUE 'REJECTED';
ALTER TYPE "ApplicationStatus" ADD VALUE 'WITHDRAWN';

-- AlterTable
ALTER TABLE "resume_skills" ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'extracted';

-- AlterTable
ALTER TABLE "tailored_resumes" ADD COLUMN     "generatorVersion" INTEGER,
ADD COLUMN     "patches" JSONB,
ADD COLUMN     "skillsLine" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "summary" TEXT;

-- AlterTable
ALTER TABLE "applications" ADD COLUMN     "outcomeAt" TIMESTAMP(3);

