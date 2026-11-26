-- AlterTable
ALTER TABLE "job_targets" ADD COLUMN     "descriptionHash" TEXT,
ADD COLUMN     "extractorVersion" INTEGER,
ADD COLUMN     "needsReview" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "preferredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "requiredGroups" JSONB;

-- AlterTable
ALTER TABLE "skill_matches" ADD COLUMN     "matchedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "requiredCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ruleVersion" INTEGER NOT NULL DEFAULT 1;

