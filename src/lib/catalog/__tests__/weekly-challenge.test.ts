// =============================================================================
// Tests: Feature 1 - Weekly Catalog Challenges (14: 4 Easy, 4 Medium, 6 Hard)
// =============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  selectWeeklyChallengeProblems,
  getOrCreateWeeklyChallengeSet,
  clearInMemoryChallengeStoreForTesting,
  getPrimaryTopic,
  runWeeklyCatalogTopUp,
} from "../weekly-challenge";
import { CURATED_CATALOG_PROBLEMS, type CatalogProblemItem } from "../catalog-data";
import { getMondayOfWeek, getTodayInTimezone } from "@/lib/date";

const FULL_CATALOG_POOL: CatalogProblemItem[] = [
  ...CURATED_CATALOG_PROBLEMS,
  {
    id: "catalog-extra-hard-1",
    title: "Alien Dictionary",
    difficulty: "HARD",
    topicTags: ["Graph"],
    patternTag: "topological-sort",
    summary: "Alien Dictionary summary",
    leetcodeQuestionId: 269,
  },
  {
    id: "catalog-extra-hard-2",
    title: "N-Queens",
    difficulty: "HARD",
    topicTags: ["Backtracking"],
    patternTag: "backtracking-n-queens",
    summary: "N-Queens summary",
    leetcodeQuestionId: 51,
  },
];

describe("Feature 1: Weekly Catalog Challenges", () => {
  beforeEach(() => {
    clearInMemoryChallengeStoreForTesting();
    vi.clearAllMocks();
  });

  describe("1. Challenge Composition & Difficulty Distribution", () => {
    it("selects exactly 14 problems with 4 Easy, 4 Medium, and 6 Hard when pool covers quota", async () => {
      const { items, note } = await selectWeeklyChallengeProblems({
        userId: "user-tester-1",
        weekStart: "2026-11-16",
        unsolvedCatalog: FULL_CATALOG_POOL,
        recentProblemIds: new Set(),
      });

      expect(items).toHaveLength(14);
      expect(note).toBeNull();

      const easy = items.filter((i) => i.difficulty === "EASY");
      const medium = items.filter((i) => i.difficulty === "MEDIUM");
      const hard = items.filter((i) => i.difficulty === "HARD");

      expect(easy).toHaveLength(4);
      expect(medium).toHaveLength(4);
      expect(hard).toHaveLength(6);

      // Positions are sequential 1..14
      for (let pos = 1; pos <= 14; pos++) {
        expect(items[pos - 1].position).toBe(pos);
      }
    });

    it("enforces variety: at most 2 problems with the same primary topic per set", async () => {
      const { items } = await selectWeeklyChallengeProblems({
        userId: "user-tester-variety",
        weekStart: "2026-11-16",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: new Set(),
      });

      const topicCounts = new Map<string, number>();
      for (const item of items) {
        const primary = getPrimaryTopic(item.problem.topicTags);
        topicCounts.set(primary, (topicCounts.get(primary) || 0) + 1);
      }

      for (const [topic, count] of topicCounts.entries()) {
        expect(count, `Topic "${topic}" exceeded max 2 problems`).toBeLessThanOrEqual(2);
      }
    });
  });

  describe("2. Determinism, Stability & Seeded PRNG", () => {
    it("is strictly stable across reloads: same (userId, weekStart) gives the exact same set and order", async () => {
      const run1 = await selectWeeklyChallengeProblems({
        userId: "user-stable-123",
        weekStart: "2026-11-16",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: new Set(),
      });

      const run2 = await selectWeeklyChallengeProblems({
        userId: "user-stable-123",
        weekStart: "2026-11-16",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: new Set(),
      });

      const ids1 = run1.items.map((i) => i.catalogProblemId);
      const ids2 = run2.items.map((i) => i.catalogProblemId);

      expect(ids1).toEqual(ids2);
    });

    it("different weeks yield different problem selections", async () => {
      const week1 = await selectWeeklyChallengeProblems({
        userId: "user-diff-weeks",
        weekStart: "2026-11-16",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: new Set(),
      });

      const week2 = await selectWeeklyChallengeProblems({
        userId: "user-diff-weeks",
        weekStart: "2026-11-23",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: new Set(),
      });

      const ids1 = week1.items.map((i) => i.catalogProblemId);
      const ids2 = week2.items.map((i) => i.catalogProblemId);

      expect(ids1).not.toEqual(ids2);
    });

    it("different users on the same week yield different selections", async () => {
      const userA = await selectWeeklyChallengeProblems({
        userId: "user-alpha",
        weekStart: "2026-11-16",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: new Set(),
      });

      const userB = await selectWeeklyChallengeProblems({
        userId: "user-beta",
        weekStart: "2026-11-16",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: new Set(),
      });

      const idsA = userA.items.map((i) => i.catalogProblemId);
      const idsB = userB.items.map((i) => i.catalogProblemId);

      expect(idsA).not.toEqual(idsB);
    });
  });

  describe("3. Exclusion of Solved and Recent Problems", () => {
    it("solved problems are never selected", async () => {
      // Exclude "Two Sum" and "Trapping Rain Water" from the unsolved catalog
      const filteredCatalog = CURATED_CATALOG_PROBLEMS.filter(
        (p) => p.title !== "Two Sum" && p.title !== "Trapping Rain Water"
      );

      const { items } = await selectWeeklyChallengeProblems({
        userId: "user-solved-check",
        weekStart: "2026-11-16",
        unsolvedCatalog: filteredCatalog,
        recentProblemIds: new Set(),
      });

      const titles = items.map((i) => i.problem.title);
      expect(titles).not.toContain("Two Sum");
      expect(titles).not.toContain("Trapping Rain Water");
    });

    it("excludes problems from the user's last 4 weekly sets when alternatives exist", async () => {
      // Mark 2 Easy problems as recent
      const recentIds = new Set(["Two Sum", "Valid Anagram"]);

      const { items } = await selectWeeklyChallengeProblems({
        userId: "user-recent-check",
        weekStart: "2026-11-16",
        unsolvedCatalog: CURATED_CATALOG_PROBLEMS,
        recentProblemIds: recentIds,
      });

      const selectedIds = items.map((i) => i.catalogProblemId);
      expect(selectedIds).not.toContain("Two Sum");
      expect(selectedIds).not.toContain("Valid Anagram");
    });
  });

  describe("4. Idempotency & Concurrent Request Safety", () => {
    it("two concurrent first loads produce one single identical challenge set", async () => {
      const [res1, res2] = await Promise.all([
        getOrCreateWeeklyChallengeSet({
          userId: "user-concurrent-1",
          timeZone: "Asia/Kolkata",
        }),
        getOrCreateWeeklyChallengeSet({
          userId: "user-concurrent-1",
          timeZone: "Asia/Kolkata",
        }),
      ]);

      expect(res1.setId).toBe(res2.setId);
      expect(res1.problems.map((p) => p.id)).toEqual(res2.problems.map((p) => p.id));
      expect(res1.problems.length).toBe(12);

      // And background top-up fills it to 14
      await runWeeklyCatalogTopUp({
        userId: "user-concurrent-1",
        weekStart: res1.weekStart,
        timeZone: "Asia/Kolkata",
      });

      const resAfter = await getOrCreateWeeklyChallengeSet({
        userId: "user-concurrent-1",
        timeZone: "Asia/Kolkata",
      });
      expect(resAfter.problems).toHaveLength(14);
    });
  });

  describe("5. Timezone & Week Boundaries", () => {
    it("calculates Monday of current week correctly across various days", () => {
      expect(getMondayOfWeek("2026-11-16")).toBe("2026-11-16"); // Monday
      expect(getMondayOfWeek("2026-11-18")).toBe("2026-11-16"); // Wednesday
      expect(getMondayOfWeek("2026-11-20")).toBe("2026-11-16"); // Friday
      expect(getMondayOfWeek("2026-11-22")).toBe("2026-11-16"); // Sunday
      expect(getMondayOfWeek("2026-11-23")).toBe("2026-11-23"); // Next Monday
    });

    it("respects timezone boundaries: Sunday night in UTC is Monday in Asia/Kolkata", () => {
      // 2026-11-15 20:00:00 UTC is Sunday in UTC, but Monday 2026-11-16 01:30:00 in Asia/Kolkata
      const testMoment = new Date("2026-11-15T20:00:00.000Z");

      const kolkataToday = getTodayInTimezone("Asia/Kolkata", testMoment);
      const utcToday = getTodayInTimezone("UTC", testMoment);

      expect(kolkataToday).toBe("2026-11-16"); // Monday in Kolkata
      expect(utcToday).toBe("2026-11-15"); // Sunday in UTC

      expect(getMondayOfWeek(kolkataToday)).toBe("2026-11-16");
      expect(getMondayOfWeek(utcToday)).toBe("2026-11-09");
    });
  });

  describe("6. Ordered Relaxation Fallbacks", () => {
    it("relaxes rules in order when pool is constrained", async () => {
      // Create a small mock pool: only 4 Easy, all recent or all same topic
      const mockPool: CatalogProblemItem[] = [
        { id: "e1", title: "Easy 1", difficulty: "EASY", topicTags: ["Arrays"], patternTag: "general", summary: "e1" },
        { id: "e2", title: "Easy 2", difficulty: "EASY", topicTags: ["Arrays"], patternTag: "general", summary: "e2" },
        { id: "e3", title: "Easy 3", difficulty: "EASY", topicTags: ["Arrays"], patternTag: "general", summary: "e3" },
        { id: "e4", title: "Easy 4", difficulty: "EASY", topicTags: ["Arrays"], patternTag: "general", summary: "e4" },
        // Medium
        { id: "m1", title: "Med 1", difficulty: "MEDIUM", topicTags: ["Tree"], patternTag: "general", summary: "m1" },
        { id: "m2", title: "Med 2", difficulty: "MEDIUM", topicTags: ["Tree"], patternTag: "general", summary: "m2" },
        { id: "m3", title: "Med 3", difficulty: "MEDIUM", topicTags: ["DP"], patternTag: "general", summary: "m3" },
        { id: "m4", title: "Med 4", difficulty: "MEDIUM", topicTags: ["DP"], patternTag: "general", summary: "m4" },
        // Hard
        { id: "h1", title: "Hard 1", difficulty: "HARD", topicTags: ["Graph"], patternTag: "general", summary: "h1" },
        { id: "h2", title: "Hard 2", difficulty: "HARD", topicTags: ["Graph"], patternTag: "general", summary: "h2" },
        { id: "h3", title: "Hard 3", difficulty: "HARD", topicTags: ["Graph"], patternTag: "general", summary: "h3" },
        { id: "h4", title: "Hard 4", difficulty: "HARD", topicTags: ["Trie"], patternTag: "general", summary: "h4" },
        { id: "h5", title: "Hard 5", difficulty: "HARD", topicTags: ["Trie"], patternTag: "general", summary: "h5" },
        { id: "h6", title: "Hard 6", difficulty: "HARD", topicTags: ["Trie"], patternTag: "general", summary: "h6" },
      ];

      // Mark e3 and e4 as recent: relaxation 1 allows them
      // All 4 are "Arrays": relaxation 2 allows > 2 per topic
      const { items } = await selectWeeklyChallengeProblems({
        userId: "user-relaxation",
        weekStart: "2026-11-16",
        unsolvedCatalog: mockPool,
        recentProblemIds: new Set(["e3", "e4"]),
      });

      expect(items).toHaveLength(14);
      const easySelected = items.filter((i) => i.difficulty === "EASY");
      expect(easySelected).toHaveLength(4);
    });
  });
});
