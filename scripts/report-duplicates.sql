-- =============================================================================
-- Read-Only Query: Duplicate Catalog Rows and Referencing Tables
-- =============================================================================

-- 1. Check duplicate catalog rows by normalized title (or leetcodeQuestionId if present)
SELECT 
    LOWER(TRIM("title")) AS normalized_title,
    COUNT(*) AS row_count,
    STRING_AGG("id", ', ') AS catalog_ids,
    STRING_AGG(COALESCE("patternTag", 'none'), ', ') AS pattern_tags
FROM "CatalogProblem"
GROUP BY LOWER(TRIM("title"))
HAVING COUNT(*) > 1
ORDER BY row_count DESC;

-- 2. If "leetcodeQuestionId" column exists, check duplicate rows by LeetCode question number:
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'CatalogProblem' AND column_name = 'leetcodeQuestionId'
    ) THEN
        RAISE NOTICE 'Checking duplicates by leetcodeQuestionId...';
    END IF;
END $$;

-- 3. Count total catalog rows
SELECT COUNT(*) AS total_catalog_rows FROM "CatalogProblem";

-- 4. Tables referencing CatalogProblem:
-- A) Problem table referencing catalogProblemId
SELECT COUNT(*) AS problem_catalog_refs 
FROM "Problem" 
WHERE "catalogProblemId" IS NOT NULL;

-- B) DailyQuestion table referencing catalogProblemId (cached daily recommendations)
SELECT COUNT(*) AS daily_question_catalog_refs 
FROM "DailyQuestion" 
WHERE "catalogProblemId" IS NOT NULL;

-- C) RoadmapItem table referencing catalog rows in JSON problemIds array
SELECT COUNT(*) AS roadmap_items_with_problem_refs 
FROM "RoadmapItem" 
WHERE jsonb_array_length("problemIds") > 0;
