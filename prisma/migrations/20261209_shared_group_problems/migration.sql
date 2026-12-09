ALTER TYPE "ProblemStatus" ADD VALUE 'UNSOLVED' BEFORE 'ATTEMPTED';

ALTER TABLE "Problem" ADD COLUMN "sharedProblemSourceId" TEXT;

CREATE UNIQUE INDEX "Problem_userId_sharedProblemSourceId_key"
  ON "Problem"("userId", "sharedProblemSourceId");

CREATE TABLE "GroupProblem" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "addedById" TEXT,
  "identity" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "difficulty" "Difficulty" NOT NULL,
  "leetcodeQuestionId" INTEGER,
  "titleSlug" TEXT,
  "catalogProblemId" TEXT,
  "sourceProblemId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GroupProblem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GroupProblem_groupId_fkey" FOREIGN KEY ("groupId")
    REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "GroupProblem_addedById_fkey" FOREIGN KEY ("addedById")
    REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "GroupProblem_groupId_identity_key"
  ON "GroupProblem"("groupId", "identity");
CREATE INDEX "GroupProblem_groupId_createdAt_id_idx"
  ON "GroupProblem"("groupId", "createdAt", "id");
CREATE INDEX "GroupProblem_addedById_idx" ON "GroupProblem"("addedById");
