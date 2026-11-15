-- =============================================================================
-- Migration: Deduplicate CatalogProblem, repoint references, and add unique constraints
-- =============================================================================

DO $$
DECLARE
    dup_record RECORD;
    user_conflict RECORD;
BEGIN
    -- 1. Ensure columns exist on CatalogProblem
    ALTER TABLE "CatalogProblem" ADD COLUMN IF NOT EXISTS "slug" TEXT;
    ALTER TABLE "CatalogProblem" ADD COLUMN IF NOT EXISTS "leetcodeQuestionId" INTEGER;

    -- 2. Populate slug for rows where slug is NULL
    UPDATE "CatalogProblem"
    SET "slug" = LOWER(REGEXP_REPLACE(REGEXP_REPLACE(TRIM("title"), '[^a-zA-Z0-9\s-]', '', 'g'), '\s+', '-', 'g'))
    WHERE "slug" IS NULL;

    -- 3. Populate leetcodeQuestionId from summary if extracted from LeetCode import text
    UPDATE "CatalogProblem"
    SET "leetcodeQuestionId" = (SUBSTRING("summary" FROM 'Imported LeetCode problem #([0-9]+)'))::INTEGER
    WHERE "leetcodeQuestionId" IS NULL AND "summary" ~ 'Imported LeetCode problem #([0-9]+)';

    UPDATE "CatalogProblem"
    SET "leetcodeQuestionId" = (SUBSTRING("summary" FROM 'LeetCode Problem #([0-9]+)'))::INTEGER
    WHERE "leetcodeQuestionId" IS NULL AND "summary" ~ 'LeetCode Problem #([0-9]+)';

    -- 4. Temporary table mapping duplicates to their kept richest row
    CREATE TEMP TABLE tmp_catalog_dups (
        dup_id TEXT PRIMARY KEY,
        kept_id TEXT NOT NULL
    ) ON COMMIT DROP;

    -- Duplicates by leetcodeQuestionId (where present)
    INSERT INTO tmp_catalog_dups (dup_id, kept_id)
    WITH ranked_by_num AS (
        SELECT 
            id,
            "leetcodeQuestionId",
            FIRST_VALUE(id) OVER (
                PARTITION BY "leetcodeQuestionId"
                ORDER BY 
                    COALESCE(jsonb_array_length("topicTags"), 0) DESC,
                    LENGTH("summary") DESC,
                    "createdAt" ASC
            ) AS kept_id,
            ROW_NUMBER() OVER (
                PARTITION BY "leetcodeQuestionId"
                ORDER BY 
                    COALESCE(jsonb_array_length("topicTags"), 0) DESC,
                    LENGTH("summary") DESC,
                    "createdAt" ASC
            ) AS rn
        FROM "CatalogProblem"
        WHERE "leetcodeQuestionId" IS NOT NULL
    )
    SELECT id, kept_id
    FROM ranked_by_num
    WHERE rn > 1;

    -- Duplicates by normalized title (for rows without leetcodeQuestionId or not already matched)
    INSERT INTO tmp_catalog_dups (dup_id, kept_id)
    WITH ranked_by_title AS (
        SELECT 
            id,
            FIRST_VALUE(id) OVER (
                PARTITION BY LOWER(TRIM("title"))
                ORDER BY 
                    COALESCE(jsonb_array_length("topicTags"), 0) DESC,
                    LENGTH("summary") DESC,
                    "createdAt" ASC
            ) AS kept_id,
            ROW_NUMBER() OVER (
                PARTITION BY LOWER(TRIM("title"))
                ORDER BY 
                    COALESCE(jsonb_array_length("topicTags"), 0) DESC,
                    LENGTH("summary") DESC,
                    "createdAt" ASC
            ) AS rn
        FROM "CatalogProblem"
        WHERE id NOT IN (SELECT dup_id FROM tmp_catalog_dups)
    )
    SELECT id, kept_id
    FROM ranked_by_title
    WHERE rn > 1
    ON CONFLICT (dup_id) DO NOTHING;

    -- 5. Repoint DailyQuestion.catalogProblemId
    UPDATE "DailyQuestion" dq
    SET "catalogProblemId" = td.kept_id
    FROM tmp_catalog_dups td
    WHERE dq."catalogProblemId" = td.dup_id;

    -- 6. Repoint RoadmapItem.problemIds (jsonb array of strings)
    UPDATE "RoadmapItem" ri
    SET "problemIds" = (
        SELECT jsonb_agg(DISTINCT CASE WHEN td.kept_id IS NOT NULL THEN td.kept_id ELSE elem END)
        FROM jsonb_array_elements_text(ri."problemIds") AS elem
        LEFT JOIN tmp_catalog_dups td ON td.dup_id = elem
    )
    WHERE EXISTS (
        SELECT 1 
        FROM jsonb_array_elements_text(ri."problemIds") AS elem
        JOIN tmp_catalog_dups td ON td.dup_id = elem
    );

    -- 7. Handle Problem references & merge conflicting user records:
    -- A user might track dup_id AND kept_id. Find conflicts:
    FOR user_conflict IN
        SELECT 
            p_dup.id AS dup_prob_id,
            p_kept.id AS kept_prob_id,
            p_dup."userId" AS user_id,
            p_dup.status AS dup_status,
            p_kept.status AS kept_status
        FROM "Problem" p_dup
        JOIN tmp_catalog_dups td ON p_dup."catalogProblemId" = td.dup_id
        JOIN "Problem" p_kept ON p_kept."catalogProblemId" = td.kept_id AND p_kept."userId" = p_dup."userId"
    LOOP
        -- If dup was solved and kept was not, update kept to solved
        IF user_conflict.dup_status = 'SOLVED' AND user_conflict.kept_status != 'SOLVED' THEN
            UPDATE "Problem"
            SET status = 'SOLVED',
                "solvedAt" = COALESCE("solvedAt", NOW())
            WHERE id = user_conflict.kept_prob_id;
        END IF;

        -- Repoint submissions and test cases
        UPDATE "Submission"
        SET "problemId" = user_conflict.kept_prob_id
        WHERE "problemId" = user_conflict.dup_prob_id;

        UPDATE "TestCase"
        SET "problemId" = user_conflict.kept_prob_id
        WHERE "problemId" = user_conflict.dup_prob_id;

        -- Merge topics
        INSERT INTO "TopicOnProblem" ("problemId", "topicId", "assignedAt")
        SELECT user_conflict.kept_prob_id, "topicId", "assignedAt"
        FROM "TopicOnProblem"
        WHERE "problemId" = user_conflict.dup_prob_id
        ON CONFLICT ("problemId", "topicId") DO NOTHING;

        DELETE FROM "TopicOnProblem" WHERE "problemId" = user_conflict.dup_prob_id;

        -- Delete the duplicate Problem record
        DELETE FROM "Problem" WHERE id = user_conflict.dup_prob_id;
    END LOOP;

    -- For remaining Problem rows pointing to dup_id, repoint them to kept_id
    UPDATE "Problem" p
    SET "catalogProblemId" = td.kept_id
    FROM tmp_catalog_dups td
    WHERE p."catalogProblemId" = td.dup_id;

    -- 8. Delete the duplicate catalog rows
    DELETE FROM "CatalogProblem"
    WHERE id IN (SELECT dup_id FROM tmp_catalog_dups);

    -- Clean up patternTag on any imported catalog rows so internal tag is gone
    UPDATE "CatalogProblem"
    SET "patternTag" = NULL
    WHERE "patternTag" = 'imported-from-leetcode' OR "patternTag" LIKE '#%';

    -- 9. Add unique constraints and supporting indexes
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE tablename = 'CatalogProblem' AND indexname = 'CatalogProblem_leetcodeQuestionId_key'
    ) THEN
        CREATE UNIQUE INDEX "CatalogProblem_leetcodeQuestionId_key" ON "CatalogProblem"("leetcodeQuestionId");
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE tablename = 'CatalogProblem' AND indexname = 'CatalogProblem_slug_key'
    ) THEN
        CREATE UNIQUE INDEX "CatalogProblem_slug_key" ON "CatalogProblem"("slug");
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE tablename = 'CatalogProblem' AND indexname = 'CatalogProblem_slug_idx'
    ) THEN
        CREATE INDEX "CatalogProblem_slug_idx" ON "CatalogProblem"("slug");
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE tablename = 'CatalogProblem' AND indexname = 'CatalogProblem_leetcodeQuestionId_idx'
    ) THEN
        CREATE INDEX "CatalogProblem_leetcodeQuestionId_idx" ON "CatalogProblem"("leetcodeQuestionId");
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE tablename = 'Problem' AND indexname = 'Problem_userId_leetcodeQuestionId_status_idx'
    ) THEN
        CREATE INDEX "Problem_userId_leetcodeQuestionId_status_idx" ON "Problem"("userId", "leetcodeQuestionId", "status");
    END IF;

END $$;
