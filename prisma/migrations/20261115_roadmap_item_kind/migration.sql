-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "RoadmapItemKind" AS ENUM ('DAILY', 'WEEKLY_CHALLENGE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterTable
ALTER TABLE "RoadmapItem" ADD COLUMN IF NOT EXISTS "kind" "RoadmapItemKind" NOT NULL DEFAULT 'DAILY';

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RoadmapItem_roadmapId_weekNumber_kind_idx" ON "RoadmapItem"("roadmapId", "weekNumber", "kind");
