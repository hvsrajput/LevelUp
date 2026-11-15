// =============================================================================
// Seed Script: Seed Problem Catalog into Neon PostgreSQL (Idempotent)
// =============================================================================

import { PrismaClient } from "@prisma/client";
import { CURATED_CATALOG_PROBLEMS } from "../src/lib/catalog/catalog-data";
import { sanitizeCatalogTags, sanitizePatternTag, generateCatalogSlug } from "../src/lib/catalog/dedup";

const prisma = new PrismaClient();

export async function seedCatalog(client: PrismaClient = prisma) {
  console.log(`Starting seeding of ${CURATED_CATALOG_PROBLEMS.length} catalog problems...`);

  let createdCount = 0;
  let updatedCount = 0;

  for (const problem of CURATED_CATALOG_PROBLEMS) {
    const slug = generateCatalogSlug(problem.title);
    const topicTags = sanitizeCatalogTags(problem.topicTags || []);
    const patternTag = sanitizePatternTag(problem.patternTag);

    if (problem.leetcodeQuestionId != null) {
      const existing = await client.catalogProblem.findUnique({
        where: { leetcodeQuestionId: problem.leetcodeQuestionId },
      });

      if (existing) {
        await client.catalogProblem.update({
          where: { leetcodeQuestionId: problem.leetcodeQuestionId },
          data: {
            title: problem.title,
            slug,
            difficulty: problem.difficulty,
            topicTags,
            patternTag,
            summary: problem.summary,
          },
        });
        updatedCount++;
      } else {
        await client.catalogProblem.create({
          data: {
            title: problem.title,
            slug,
            leetcodeQuestionId: problem.leetcodeQuestionId,
            difficulty: problem.difficulty,
            topicTags,
            patternTag,
            summary: problem.summary,
          },
        });
        createdCount++;
      }
    } else {
      const existing = await client.catalogProblem.findUnique({
        where: { slug },
      });

      if (existing) {
        await client.catalogProblem.update({
          where: { slug },
          data: {
            title: problem.title,
            difficulty: problem.difficulty,
            topicTags,
            patternTag,
            summary: problem.summary,
          },
        });
        updatedCount++;
      } else {
        await client.catalogProblem.create({
          data: {
            title: problem.title,
            slug,
            difficulty: problem.difficulty,
            topicTags,
            patternTag,
            summary: problem.summary,
          },
        });
        createdCount++;
      }
    }
  }

  console.log(
    `✅ Seeding complete! Created: ${createdCount}, Updated: ${updatedCount}, Total: ${CURATED_CATALOG_PROBLEMS.length}`
  );

  return { createdCount, updatedCount, total: CURATED_CATALOG_PROBLEMS.length };
}

async function main() {
  await seedCatalog(prisma);
}

if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
  main()
    .catch((e) => {
      console.error("❌ Error seeding problem catalog:", e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
