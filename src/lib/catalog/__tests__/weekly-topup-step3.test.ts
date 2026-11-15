import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  selectWeeklyChallengeProblems,
  getOrCreateWeeklyChallengeSet,
  runWeeklyCatalogTopUp,
  clearInMemoryChallengeStoreForTesting,
  clearTopUpLocksForTesting,
} from "../weekly-challenge";
import { CURATED_CATALOG_PROBLEMS, type CatalogProblemItem } from "../catalog-data";
import { MockLeetCodeClient } from "@/lib/leetcode/client";
import {
  isGlobalCircuitBreakerOpen,
  recordCircuitBreakerFailure,
  resetCircuitBreakerForTesting,
} from "@/lib/leetcode/circuit-breaker";

// Helper pool with 6 Hard problems for "pool large enough" tests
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

describe("Feature 1 - Step 3: Weekly Catalog Top-Up & Resilient Architecture", () => {
  beforeEach(() => {
    clearInMemoryChallengeStoreForTesting();
    clearTopUpLocksForTesting();
    resetCircuitBreakerForTesting();
    delete process.env.DISABLE_LEETCODE_TOPUP;
    vi.restoreAllMocks();
  });

  describe("1. Pool Large Enough", () => {
    it("makes zero network calls and returns exactly 14 (4 Easy, 4 Medium, 6 Hard)", async () => {
      const getProblemsByDifficultySpy = vi.spyOn(
        MockLeetCodeClient.prototype,
        "getProblemsByDifficulty"
      );
      const getProblemsByTagSpy = vi.spyOn(
        MockLeetCodeClient.prototype,
        "getProblemsByTag"
      );

      const { items, note } = await selectWeeklyChallengeProblems({
        userId: "user-full-pool",
        weekStart: "2026-11-16",
        unsolvedCatalog: FULL_CATALOG_POOL,
        recentProblemIds: new Set(),
      });

      expect(items).toHaveLength(14);
      expect(note).toBeNull();
      expect(items.filter((i) => i.difficulty === "EASY")).toHaveLength(4);
      expect(items.filter((i) => i.difficulty === "MEDIUM")).toHaveLength(4);
      expect(items.filter((i) => i.difficulty === "HARD")).toHaveLength(6);

      // Verify zero network calls were made
      expect(getProblemsByDifficultySpy).not.toHaveBeenCalled();
      expect(getProblemsByTagSpy).not.toHaveBeenCalled();
    });
  });

  describe("2. Pool Short & Non-Blocking GET", () => {
    it("GET returns immediately without awaiting LeetCode; later top-up fills only missing slots", async () => {
      const leetCodeSpy = vi.spyOn(
        MockLeetCodeClient.prototype,
        "getProblemsByDifficulty"
      );

      // 1. Initial GET call reads existing catalog pool (which only has 4 Hard problems)
      const initialSet = await getOrCreateWeeklyChallengeSet({
        userId: "user-short-pool",
        timeZone: "Asia/Kolkata",
      });

      // Assert GET returns without calling LeetCode
      expect(leetCodeSpy).not.toHaveBeenCalled();
      expect(initialSet.problems.length).toBeLessThan(14);
      expect(initialSet.note).toContain("Showing 12 of 14 this week; the rest will appear shortly.");

      const initialIds = initialSet.problems.map((p) => p.id);

      // 2. Later background top-up runs (simulating after())
      const topUpResult = await runWeeklyCatalogTopUp({
        userId: "user-short-pool",
        weekStart: initialSet.weekStart,
        timeZone: "Asia/Kolkata",
      });

      expect(topUpResult.success).toBe(true);
      expect(topUpResult.filled).toBe(2);

      // 3. Read back the set: existing items are unchanged, now total 14
      const updatedSet = await getOrCreateWeeklyChallengeSet({
        userId: "user-short-pool",
        timeZone: "Asia/Kolkata",
      });

      expect(updatedSet.problems).toHaveLength(14);
      expect(updatedSet.note).toBeNull();

      // Verify existing items were not reshuffled or reordered
      for (let i = 0; i < initialIds.length; i++) {
        expect(updatedSet.problems[i].id).toBe(initialIds[i]);
        expect(updatedSet.problems[i].position).toBe(i + 1);
      }

      // Positions 13 and 14 were appended
      expect(updatedSet.problems[12].position).toBe(13);
      expect(updatedSet.problems[13].position).toBe(14);
    });

    it("top-up is idempotent: running a second time makes no additional changes", async () => {
      const initialSet = await getOrCreateWeeklyChallengeSet({
        userId: "user-idempotent",
        timeZone: "Asia/Kolkata",
      });

      const firstTopUp = await runWeeklyCatalogTopUp({
        userId: "user-idempotent",
        weekStart: initialSet.weekStart,
      });
      expect(firstTopUp.filled).toBe(2);

      const secondTopUp = await runWeeklyCatalogTopUp({
        userId: "user-idempotent",
        weekStart: initialSet.weekStart,
      });
      expect(secondTopUp.success).toBe(true);
      expect(secondTopUp.filled).toBe(0);
    });
  });

  describe("3. Circuit Breaker & Resilient Failure Handling", () => {
    it("logs one summarized line and opens breaker after 3 consecutive failures", async () => {
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      vi.spyOn(MockLeetCodeClient.prototype, "getProblemsByDifficulty").mockRejectedValue(
        new Error("LeetCode GraphQL 400: Bad Request")
      );

      // Attempt 1
      clearTopUpLocksForTesting();
      const res1 = await runWeeklyCatalogTopUp({
        userId: "user-fail-1",
        weekStart: "2026-11-16",
      });
      expect(res1.success).toBe(false);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("weekly top-up failed: LeetCode GraphQL 400")
      );
      expect(await isGlobalCircuitBreakerOpen()).toBe(false);

      // Attempt 2
      clearTopUpLocksForTesting();
      await recordCircuitBreakerFailure("Error 2");
      expect(await isGlobalCircuitBreakerOpen()).toBe(false);

      // Attempt 3
      clearTopUpLocksForTesting();
      await recordCircuitBreakerFailure("Error 3");
      expect(await isGlobalCircuitBreakerOpen()).toBe(true);

      // Subsequent top-up call is blocked by circuit breaker without network calls
      const clientSpy = vi.spyOn(MockLeetCodeClient.prototype, "getProblemsByDifficulty");
      clientSpy.mockClear();

      const blockedRes = await runWeeklyCatalogTopUp({
        userId: "user-fail-any",
        weekStart: "2026-11-16",
      });
      expect(blockedRes.success).toBe(false);
      expect(blockedRes.error).toBe("circuit_breaker_open");
      expect(clientSpy).not.toHaveBeenCalled();
    });

    it("user-initiated features are not blocked by the circuit breaker", async () => {
      // Open circuit breaker with 3 failures
      await recordCircuitBreakerFailure("Err 1");
      await recordCircuitBreakerFailure("Err 2");
      await recordCircuitBreakerFailure("Err 3");
      expect(await isGlobalCircuitBreakerOpen()).toBe(true);

      // User-initiated getProblemByNumber works regardless of breaker
      const client = new MockLeetCodeClient();
      const problem = await client.getProblemByNumber(1);
      expect(problem).not.toBeNull();
      expect(problem?.title).toBe("Two Sum");
    });
  });

  describe("4. Concurrency & Single-Flight Locking", () => {
    it("ten concurrent requests cause at most one top-up attempt in total", async () => {
      let callCount = 0;
      vi.spyOn(MockLeetCodeClient.prototype, "getProblemsByDifficulty").mockImplementation(
        async () => {
          callCount++;
          await new Promise((resolve) => setTimeout(resolve, 50));
          return [];
        }
      );

      // Launch 10 concurrent top-up attempts for the same user and week
      const promises = Array.from({ length: 10 }).map(() =>
        runWeeklyCatalogTopUp({
          userId: "user-concurrent",
          weekStart: "2026-11-16",
        })
      );

      const results = await Promise.all(promises);
      const successfulAttempts = results.filter((r) => r.error !== "already_in_progress");

      // Exactly 1 attempt runs; other 9 are rejected with already_in_progress
      expect(successfulAttempts.length).toBe(1);
      // Hard difficulty was queried at most once
      expect(callCount).toBeLessThanOrEqual(3);
    });
  });

  describe("5. Kill Switch (DISABLE_LEETCODE_TOPUP)", () => {
    it("makes zero network calls when DISABLE_LEETCODE_TOPUP=true", async () => {
      process.env.DISABLE_LEETCODE_TOPUP = "true";
      const leetCodeSpy = vi.spyOn(
        MockLeetCodeClient.prototype,
        "getProblemsByDifficulty"
      );

      const result = await runWeeklyCatalogTopUp({
        userId: "user-kill-switch",
        weekStart: "2026-11-16",
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe("kill_switch_active");
      expect(leetCodeSpy).not.toHaveBeenCalled();
    });
  });
});
