// =============================================================================
// Report Duplicate Catalog Rows & Foreign References (Read-Only)
// =============================================================================

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("=== Read-Only Catalog Duplicates & References Report ===\n");

  if (!process.env.DATABASE_URL) {
    console.warn(
      "⚠️ DATABASE_URL is not set. Please set DATABASE_URL to connect to the database."
    );
    return;
  }

  // 1. Check if leetcodeQuestionId column exists on CatalogProblem
  const columns: Array<{ column_name: string }> = await prisma.$queryRawUnsafe(`
    SELECT column_name 
    FROM information_schema.columns 
    WHERE table_name = 'CatalogProblem'
  `);
  const colNames = new Set(columns.map((c) => c.column_name));
  const hasLcCol = colNames.has("leetcodeQuestionId");

  console.log(`CatalogProblem columns detected: ${Array.from(colNames).join(", ")}`);
  console.log(`Has leetcodeQuestionId column: ${hasLcCol}\n`);

  // 2. Count duplicate groups
  if (hasLcCol) {
    // Group by leetcodeQuestionId (where present)
    const lcDuplicates: Array<{ leetcodeQuestionId: number; count: bigint; titles: string; ids: string }> =
      await prisma.$queryRawUnsafe(`
        SELECT 
          "leetcodeQuestionId",
          COUNT(*) as count,
          STRING_AGG("title", ' | ') as titles,
          STRING_AGG("id", ', ') as ids
        FROM "CatalogProblem"
        WHERE "leetcodeQuestionId" IS NOT NULL
        GROUP BY "leetcodeQuestionId"
        HAVING COUNT(*) > 1
        ORDER BY count DESC;
      `);

    console.log(`Duplicate groups by leetcodeQuestionId: ${lcDuplicates.length}`);
    for (const d of lcDuplicates) {
      console.log(`  - LeetCode #${d.leetcodeQuestionId} (count: ${d.count}): ${d.titles} [IDs: ${d.ids}]`);
    }

    // Group by normalized title where leetcodeQuestionId IS NULL
    const titleDuplicates: Array<{ norm_title: string; count: bigint; ids: string }> =
      await prisma.$queryRawUnsafe(`
        SELECT 
          LOWER(TRIM("title")) as norm_title,
          COUNT(*) as count,
          STRING_AGG("id", ', ') as ids
        FROM "CatalogProblem"
        WHERE "leetcodeQuestionId" IS NULL
        GROUP BY LOWER(TRIM("title"))
        HAVING COUNT(*) > 1
        ORDER BY count DESC;
      `);

    console.log(`\nDuplicate groups by normalized title (where leetcodeQuestionId IS NULL): ${titleDuplicates.length}`);
    for (const d of titleDuplicates) {
      console.log(`  - "${d.norm_title}" (count: ${d.count}) [IDs: ${d.ids}]`);
    }
  } else {
    // If column doesn't exist yet, extract number from summary or group by normalized title
    const titleDuplicates: Array<{ norm_title: string; count: bigint; ids: string; pattern_tags: string }> =
      await prisma.$queryRawUnsafe(`
        SELECT 
          LOWER(TRIM("title")) as norm_title,
          COUNT(*) as count,
          STRING_AGG("id", ', ') as ids,
          STRING_AGG(COALESCE("patternTag", 'none'), ', ') as pattern_tags
        FROM "CatalogProblem"
        GROUP BY LOWER(TRIM("title"))
        HAVING COUNT(*) > 1
        ORDER BY count DESC;
      `);

    console.log(`Duplicate groups by normalized title: ${titleDuplicates.length}`);
    for (const d of titleDuplicates) {
      console.log(`  - "${d.norm_title}" (count: ${d.count}) [Patterns: ${d.pattern_tags}] [IDs: ${d.ids}]`);
    }
  }

  // 3. Count total catalog rows
  const totalCount: Array<{ count: bigint }> = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*) as count FROM "CatalogProblem";
  `);
  console.log(`\nTotal CatalogProblem rows: ${totalCount[0]?.count ?? 0}`);

  // 4. Check referencing tables
  console.log("\n=== Referencing Tables & References Count ===");

  const problemRefs: Array<{ count: bigint }> = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*) as count FROM "Problem" WHERE "catalogProblemId" IS NOT NULL;
  `);
  console.log(`1. Problem.catalogProblemId references: ${problemRefs[0]?.count ?? 0}`);

  const dailyRefs: Array<{ count: bigint }> = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*) as count FROM "DailyQuestion" WHERE "catalogProblemId" IS NOT NULL;
  `);
  console.log(`2. DailyQuestion.catalogProblemId (cached recommendations): ${dailyRefs[0]?.count ?? 0}`);

  const roadmapItemRefs: Array<{ count: bigint }> = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*) as count FROM "RoadmapItem" WHERE jsonb_array_length("problemIds") > 0;
  `);
  console.log(`3. RoadmapItem.problemIds (items with assigned problems): ${roadmapItemRefs[0]?.count ?? 0}`);
}

main()
  .catch((e) => {
    console.error("Error executing report:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
