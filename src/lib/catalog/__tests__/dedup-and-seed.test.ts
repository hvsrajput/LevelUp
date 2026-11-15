// =============================================================================
// Tests: Catalog Duplication, Idempotent Seeding, and Internal Tags
// =============================================================================

import { describe, it, expect, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import {
  mergeCatalogDuplicates,
  sanitizeCatalogTags,
  sanitizePatternTag,
  generateCatalogSlug,
  type DeduplicationCatalogItem,
  type DeduplicationProblemItem,
  type DeduplicationRoadmapItem,
  type DeduplicationDailyQuestion,
} from "../dedup";
import { seedCatalog } from "../../../../scripts/seed-catalog";
import { getCatalogProblems } from "../service";

interface MockCatalogRow {
  id: string;
  title: string;
  slug?: string | null;
  leetcodeQuestionId?: number | null;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topicTags: string[];
  patternTag?: string | null;
  summary: string;
}

describe("Change 1: Catalog Duplicates, Seeding & Internal Tags", () => {
  describe("1. Idempotent Catalog Seeding", () => {
    it("running the seed twice leaves exactly one row per problem with zero net inserts on second run", async () => {
      // In-memory catalog problem store to simulate database table
      const db = new Map<string, MockCatalogRow>();

      const mockPrisma = {
        catalogProblem: {
          findUnique: vi.fn(async ({ where }: { where: { leetcodeQuestionId?: number; slug?: string } }) => {
            if (where.leetcodeQuestionId != null) {
              return db.get(`lc:${where.leetcodeQuestionId}`) || null;
            }
            if (where.slug) {
              return db.get(`slug:${where.slug}`) || null;
            }
            return null;
          }),
          create: vi.fn(async ({ data }: { data: Omit<MockCatalogRow, "id"> }) => {
            const row: MockCatalogRow = { id: `cat-${db.size + 1}`, ...data };
            if (data.leetcodeQuestionId != null) {
              db.set(`lc:${data.leetcodeQuestionId}`, row);
            }
            if (data.slug) {
              db.set(`slug:${data.slug}`, row);
            }
            return row;
          }),
          update: vi.fn(async ({
            where,
            data,
          }: {
            where: { leetcodeQuestionId?: number; slug?: string };
            data: Partial<MockCatalogRow>;
          }) => {
            let existing: MockCatalogRow | undefined;
            let key = "";
            if (where.leetcodeQuestionId != null) {
              key = `lc:${where.leetcodeQuestionId}`;
              existing = db.get(key);
            } else if (where.slug) {
              key = `slug:${where.slug}`;
              existing = db.get(key);
            }
            const updated = { ...(existing || {}), ...data } as MockCatalogRow;
            db.set(key, updated);
            return updated;
          }),
        },
      } as unknown as PrismaClient;

      // Run 1: First seed
      const res1 = await seedCatalog(mockPrisma);
      expect(res1.createdCount).toBeGreaterThan(0);
      expect(res1.updatedCount).toBe(0);
      const totalAfterRun1 = db.size;

      // Run 2: Second seed (idempotent run)
      const res2 = await seedCatalog(mockPrisma);
      expect(res2.createdCount).toBe(0);
      expect(res2.updatedCount).toBe(res1.createdCount);
      expect(db.size).toBe(totalAfterRun1); // No new rows created!
    });
  });

  describe("2. Migration: Merge Duplicates and Keep References Valid", () => {
    it("keeps the richest row, repoints all references, merges user conflicts, and deletes duplicates", () => {
      // Staged catalog with duplicates for 3Sum (#15) and Add Two Numbers (#2)
      const catalog: DeduplicationCatalogItem[] = [
        {
          id: "cat-3sum-short",
          title: "3Sum",
          leetcodeQuestionId: 15,
          difficulty: "MEDIUM",
          topicTags: ["Array", "Two Pointers"],
          summary: "Short summary",
          createdAt: new Date("2026-01-01"),
        },
        {
          id: "cat-3sum-rich",
          title: "3Sum",
          leetcodeQuestionId: 15,
          difficulty: "MEDIUM",
          topicTags: ["Array", "Two Pointers", "Sorting"],
          summary: "Given an integer array nums, return all triplets [nums[i], nums[j], nums[k]] such that i != j, i != k, and j != k, and nums[i] + nums[j] + nums[k] == 0.",
          createdAt: new Date("2026-01-02"),
        },
        {
          id: "cat-add2-rich",
          title: "Add Two Numbers",
          leetcodeQuestionId: 2,
          difficulty: "MEDIUM",
          topicTags: ["Linked List", "Math", "Recursion"],
          summary: "You are given two non-empty linked lists representing two non-negative integers. The digits are stored in reverse order...",
          createdAt: new Date("2026-01-01"),
        },
        {
          id: "cat-add2-imported",
          title: "Add Two Numbers",
          leetcodeQuestionId: 2,
          difficulty: "MEDIUM",
          topicTags: ["Linked List", "#imported-from-leetcode"],
          patternTag: "imported-from-leetcode",
          summary: "Imported LeetCode problem #2",
          createdAt: new Date("2026-01-03"),
        },
      ];

      // Staged user problems:
      // User 1 tracked BOTH 3Sum copies (cat-3sum-short as ATTEMPTED, and cat-3sum-rich as SOLVED)
      // User 2 tracked only cat-add2-imported (SOLVED)
      const problems: DeduplicationProblemItem[] = [
        {
          id: "prob-u1-short",
          userId: "user-1",
          catalogProblemId: "cat-3sum-short",
          status: "ATTEMPTED",
          submissions: [{ id: "sub-1", problemId: "prob-u1-short" }],
        },
        {
          id: "prob-u1-rich",
          userId: "user-1",
          catalogProblemId: "cat-3sum-rich",
          status: "SOLVED",
          solvedAt: new Date("2026-02-01"),
          submissions: [{ id: "sub-2", problemId: "prob-u1-rich" }],
        },
        {
          id: "prob-u2-add2",
          userId: "user-2",
          catalogProblemId: "cat-add2-imported",
          status: "SOLVED",
        },
      ];

      // Staged roadmap items referencing catalog problems
      const roadmapItems: DeduplicationRoadmapItem[] = [
        {
          id: "ri-1",
          problemIds: ["cat-3sum-short", "cat-3sum-rich", "other-p1"],
        },
        {
          id: "ri-2",
          problemIds: ["cat-add2-imported"],
        },
      ];

      // Staged daily questions referencing catalog problems
      const dailyQuestions: DeduplicationDailyQuestion[] = [
        {
          id: "dq-1",
          catalogProblemId: "cat-3sum-short",
        },
        {
          id: "dq-2",
          catalogProblemId: "cat-add2-imported",
        },
      ];

      const result = mergeCatalogDuplicates({
        catalog,
        problems,
        roadmapItems,
        dailyQuestions,
      });

      // 1. Catalog deduplication checks
      expect(result.catalog.length).toBe(2);
      expect(result.deletedCatalogCount).toBe(2);
      const remainingIds = result.catalog.map((c) => c.id);
      expect(remainingIds).toContain("cat-3sum-rich");
      expect(remainingIds).toContain("cat-add2-rich");
      expect(remainingIds).not.toContain("cat-3sum-short");
      expect(remainingIds).not.toContain("cat-add2-imported");

      // 2. DailyQuestion references repointed
      expect(result.dailyQuestions.find((d) => d.id === "dq-1")?.catalogProblemId).toBe("cat-3sum-rich");
      expect(result.dailyQuestions.find((d) => d.id === "dq-2")?.catalogProblemId).toBe("cat-add2-rich");

      // 3. RoadmapItem references repointed and deduplicated within problemIds array
      const ri1 = result.roadmapItems.find((r) => r.id === "ri-1");
      expect(ri1?.problemIds).toEqual(["cat-3sum-rich", "other-p1"]); // No duplicates in array!
      const ri2 = result.roadmapItems.find((r) => r.id === "ri-2");
      expect(ri2?.problemIds).toEqual(["cat-add2-rich"]);

      // 4. User problem conflict merged
      expect(result.mergedUserProblemsCount).toBe(1);
      const user1Problems = result.problems.filter((p) => p.userId === "user-1");
      expect(user1Problems.length).toBe(1);
      expect(user1Problems[0].catalogProblemId).toBe("cat-3sum-rich");
      expect(user1Problems[0].status).toBe("SOLVED"); // Kept solved status
      expect(user1Problems[0].submissions?.length).toBe(2); // Submissions merged

      // 5. User 2 problem repointed to kept row
      const user2Problem = result.problems.find((p) => p.userId === "user-2");
      expect(user2Problem?.catalogProblemId).toBe("cat-add2-rich");
    });
  });

  describe("3. Internal Tag Filtering", () => {
    it("excludes tags starting with '#' and 'imported-from-leetcode'", () => {
      const rawTags = [
        "Array",
        "#imported-from-leetcode",
        "Two Pointers",
        "#internal-metric",
        "imported-from-leetcode",
        "Sorting",
      ];
      const cleaned = sanitizeCatalogTags(rawTags);
      expect(cleaned).toEqual(["Array", "Two Pointers", "Sorting"]);
      expect(cleaned.some((t) => t.startsWith("#"))).toBe(false);
      expect(cleaned.some((t) => t.includes("imported-from-leetcode"))).toBe(false);
    });

    it("sanitizes patternTag to hide internal tags", () => {
      expect(sanitizePatternTag("#imported-from-leetcode")).toBeNull();
      expect(sanitizePatternTag("imported-from-leetcode")).toBeNull();
      expect(sanitizePatternTag("#internal-tag")).toBeNull();
      expect(sanitizePatternTag("two-pointers")).toBe("two-pointers");
      expect(sanitizePatternTag(null)).toBeNull();
    });

    it("generates clean slug from title", () => {
      expect(generateCatalogSlug("3Sum")).toBe("3sum");
      expect(generateCatalogSlug("Add Two Numbers")).toBe("add-two-numbers");
      expect(generateCatalogSlug("Reverse Nodes in k-Group")).toBe("reverse-nodes-in-k-group");
    });

    it("ensures getCatalogProblems never returns internal tags in topicTags", async () => {
      const res = await getCatalogProblems({ limit: 50 });
      for (const p of res.problems) {
        for (const tag of p.topicTags) {
          expect(tag.startsWith("#")).toBe(false);
          expect(tag).not.toBe("imported-from-leetcode");
        }
        if (p.patternTag) {
          expect(p.patternTag.startsWith("#")).toBe(false);
          expect(p.patternTag).not.toBe("imported-from-leetcode");
        }
      }
    });
  });
});
