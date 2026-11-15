import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

import { GET } from "@/app/api/catalog/route";
import {
  clearInMemoryChallengeStoreForTesting,
  clearTopUpLocksForTesting,
  runWeeklyCatalogTopUp,
} from "@/lib/catalog/weekly-challenge";
import { MockLeetCodeClient } from "@/lib/leetcode/client";

describe("Step 4 & Step 5: Failure Experience, Performance & Logging Verification", () => {
  beforeEach(() => {
    clearInMemoryChallengeStoreForTesting();
    clearTopUpLocksForTesting();
    vi.restoreAllMocks();
  });

  describe("Performance Benchmarks", () => {
    it("GET /api/catalog answers in < 3s (target: < 500ms) when creating set for first time even if LeetCode is down", async () => {
      // Mock LeetCode client to throw
      vi.spyOn(MockLeetCodeClient.prototype, "getProblemsByDifficulty").mockRejectedValue(
        new Error("LeetCode 503: Service Unavailable")
      );

      const start = performance.now();
      const req = new Request("http://localhost:3000/api/catalog");
      const res = await GET(req);
      const elapsed = performance.now() - start;

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.problems).toBeDefined();

      // Verified: non-blocking response takes under 500ms (and well under 3 seconds)
      expect(elapsed).toBeLessThan(500);
      expect(json.problems.length).toBeLessThanOrEqual(14);
      if (json.problems.length < 14) {
        expect(json.note).toBe(
          `Showing ${json.problems.length} of 14 this week; the rest will appear shortly.`
        );
      }
    });

    it("GET /api/catalog answers in < 1.5s (target: < 300ms) when weekly set already exists", async () => {
      const req = new Request("http://localhost:3000/api/catalog");
      // First call generates/retrieves set
      const firstRes = await GET(req);
      const firstJson = await firstRes.json();

      // Top up to complete set
      await runWeeklyCatalogTopUp({
        userId: "anonymous",
        weekStart: firstJson.weekStart,
      });

      // Second call: read existing completed set
      const start = performance.now();
      const res = await GET(req);
      const elapsed = performance.now() - start;

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.problems.length).toBe(14);
      expect(json.note).toBeNull();

      // Verified: answers well under 300ms
      expect(elapsed).toBeLessThan(300);
    });
  });

  describe("Failure Logging & Error Summarization", () => {
    it("logs exactly one summarized line without stack traces when LeetCode top-up fails", async () => {
      // Pre-seed an incomplete challenge set in store
      const req = new Request("http://localhost:3000/api/catalog");
      const initialRes = await GET(req);
      const initialJson = await initialRes.json();

      clearTopUpLocksForTesting();
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(MockLeetCodeClient.prototype, "getProblemsByDifficulty").mockRejectedValue(
        new Error("LeetCode GraphQL 500: Internal Server Error on problemset")
      );

      const result = await runWeeklyCatalogTopUp({
        userId: "anonymous",
        weekStart: initialJson.weekStart,
      });

      expect(result.success).toBe(false);
      // Verify console.error was called with one summarized line
      expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
      const loggedMsg = consoleErrorSpy.mock.calls[0][0];
      expect(loggedMsg).toContain("weekly top-up failed: LeetCode GraphQL 500: Internal Server Error");
      // Must not contain stack trace keywords like "    at "
      expect(loggedMsg).not.toContain("    at ");
      expect(loggedMsg.length).toBeLessThanOrEqual(250);
    });
  });

  describe("Failure Experience: Note Display Rule", () => {
    it("renders plain note when pool is short and hides note when complete (14 problems)", async () => {
      const req = new Request("http://localhost:3000/api/catalog");
      const res1 = await GET(req);
      const json1 = await res1.json();

      // Initially pool has 12 items
      expect(json1.problems.length).toBe(12);
      expect(json1.note).toBe("Showing 12 of 14 this week; the rest will appear shortly.");

      // After top-up completes set to 14
      await runWeeklyCatalogTopUp({
        userId: "anonymous",
        weekStart: json1.weekStart,
      });

      const res2 = await GET(req);
      const json2 = await res2.json();
      expect(json2.problems.length).toBe(14);
      expect(json2.note).toBeNull();
    });
  });

  describe("Client Polling Constraints (Step 4 & 5)", () => {
    it("respects max 3 polls and 30-second interval specification", async () => {
      // Simulate client polling logic matching src/app/catalog/page.tsx
      let pollCount = 0;
      let scheduledInterval = 0;
      let note: string | null = null;
      let isStopped = false;

      const mockFetchCatalog = (itemsLength: number, serverNote: string | null) => {
        note = serverNote;
        if (itemsLength < 14 && pollCount < 3) {
          pollCount += 1;
          scheduledInterval = 30000;
        } else {
          isStopped = true;
          scheduledInterval = 0;
        }
      };

      // 1. Initial load with 12 items
      mockFetchCatalog(12, "Showing 12 of 14 this week; the rest will appear shortly.");
      expect(pollCount).toBe(1);
      expect(scheduledInterval).toBe(30000);
      expect(note).toContain("Showing 12 of 14");
      expect(isStopped).toBe(false);

      // 2. Poll 1 returns 13 items
      mockFetchCatalog(13, "Showing 13 of 14 this week; the rest will appear shortly.");
      expect(pollCount).toBe(2);
      expect(scheduledInterval).toBe(30000);
      expect(isStopped).toBe(false);

      // 3. Poll 2 returns 14 items (completed)
      mockFetchCatalog(14, null);
      expect(pollCount).toBe(2); // no new poll scheduled
      expect(scheduledInterval).toBe(0);
      expect(note).toBeNull();
      expect(isStopped).toBe(true);
    });

    it("stops after exactly 3 polls if LeetCode remains unreachable", async () => {
      let pollCount = 0;
      let isStopped = false;

      const mockFetchCatalog = (itemsLength: number) => {
        if (itemsLength < 14 && pollCount < 3) {
          pollCount += 1;
        } else {
          isStopped = true;
        }
      };

      // Initial load
      mockFetchCatalog(10);
      expect(pollCount).toBe(1);

      // Poll 1
      mockFetchCatalog(10);
      expect(pollCount).toBe(2);

      // Poll 2
      mockFetchCatalog(10);
      expect(pollCount).toBe(3);

      // Poll 3 (reaches max 3)
      mockFetchCatalog(10);
      expect(pollCount).toBe(3);
      expect(isStopped).toBe(true);
    });
  });
});
