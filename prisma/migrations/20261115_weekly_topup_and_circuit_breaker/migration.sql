-- AlterTable
ALTER TABLE "WeeklyChallengeSet" ADD COLUMN "lastTopUpAttemptAt" TIMESTAMP(3),
ADD COLUMN "lastTopUpError" TEXT;

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SystemSetting_pkey" PRIMARY KEY ("key")
);
