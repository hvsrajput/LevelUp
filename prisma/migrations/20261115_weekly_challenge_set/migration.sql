-- =============================================================================
-- Migration: 20261115_weekly_challenge_set
-- Adds WeeklyChallengeSet and WeeklyChallengeItem for 14-challenge weekly catalog
-- =============================================================================

-- CreateTable
CREATE TABLE IF NOT EXISTS "WeeklyChallengeSet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WeeklyChallengeSet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "WeeklyChallengeItem" (
    "id" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "catalogProblemId" TEXT NOT NULL,
    "difficulty" "Difficulty" NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "WeeklyChallengeItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyChallengeSet_userId_weekStart_key" ON "WeeklyChallengeSet"("userId", "weekStart");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WeeklyChallengeSet_userId_idx" ON "WeeklyChallengeSet"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "WeeklyChallengeItem_setId_catalogProblemId_key" ON "WeeklyChallengeItem"("setId", "catalogProblemId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WeeklyChallengeItem_setId_idx" ON "WeeklyChallengeItem"("setId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "WeeklyChallengeItem_catalogProblemId_idx" ON "WeeklyChallengeItem"("catalogProblemId");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'WeeklyChallengeSet_userId_fkey'
    ) THEN
        ALTER TABLE "WeeklyChallengeSet" ADD CONSTRAINT "WeeklyChallengeSet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'WeeklyChallengeItem_setId_fkey'
    ) THEN
        ALTER TABLE "WeeklyChallengeItem" ADD CONSTRAINT "WeeklyChallengeItem_setId_fkey" FOREIGN KEY ("setId") REFERENCES "WeeklyChallengeSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'WeeklyChallengeItem_catalogProblemId_fkey'
    ) THEN
        ALTER TABLE "WeeklyChallengeItem" ADD CONSTRAINT "WeeklyChallengeItem_catalogProblemId_fkey" FOREIGN KEY ("catalogProblemId") REFERENCES "CatalogProblem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
