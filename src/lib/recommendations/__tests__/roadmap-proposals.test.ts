import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getCandidatesForTopic,
  generateProposalForShortfalls,
  importRoadmapProblems,
  clearCandidateCacheForTesting,
  sanitizeProblemDescription,
  type ShortfallSlot,
} from "../roadmap-proposals";
import {
  scheduleRoadmapProblems,
  type RoadmapWeeklyPlan,
} from "../roadmap";
import { MockLeetCodeClient } from "@/lib/leetcode/client";
import { prisma } from "@/lib/prisma";
import type { CatalogProblemItem } from "@/lib/catalog/catalog-data";

describe("Roadmap Candidate Proposals & Verification (Change 3)", () => {
  beforeEach(() => {
    clearCandidateCacheForTesting();
    vi.restoreAllMocks();
  });

  describe("Candidate Caching & LeetCode Sourcing", () => {
    it("uses 24-hour in-memory cache for topic candidates", async () => {
      const spy = vi.spyOn(MockLeetCodeClient.prototype, "getProblemsByTag");

      // First call: calls client
      const first = await getCandidatesForTopic("sliding window");
      expect(first.length).toBeGreaterThan(0);
      const callCountAfterFirst = spy.mock.calls.length;
      expect(callCountAfterFirst).toBeGreaterThan(0);

      // Second call: must return cached candidates without calling client again
      const second = await getCandidatesForTopic("sliding window");
      expect(second).toEqual(first);
      expect(spy.mock.calls.length).toBe(callCountAfterFirst);

      // After clearing cache, client is called again
      clearCandidateCacheForTesting();
      await getCandidatesForTopic("sliding window");
      expect(spy.mock.calls.length).toBe(callCountAfterFirst + 1);
    });

    it("falls back to curated static problems for patterns with no LeetCode tag (e.g. Intervals)", async () => {
      const candidates = await getCandidatesForTopic("intervals");
      expect(candidates.length).toBeGreaterThan(0);
      expect(candidates.some((c) => c.title === "Merge Intervals")).toBe(true);
      expect(candidates.every((c) => !c.paidOnly)).toBe(true);
    });

    it("sanitizes HTML from problem descriptions", () => {
      const raw = "<p>Given an array of integers <code>nums</code>.</p><pre>Example 1: [1,2,3]</pre>";
      const sanitized = sanitizeProblemDescription(raw);
      expect(sanitized).not.toContain("<p>");
      expect(sanitized).not.toContain("<code>");
      expect(sanitized).not.toContain("<pre>");
      expect(sanitized).toContain("Given an array of integers nums");
    });
  });

  describe("Shortfall Analysis & Candidate Selection", () => {
    it("returns null when there are no shortfalls", async () => {
      const proposal = await generateProposalForShortfalls({
        shortfalls: [],
        catalogPool: [],
        userSolvedLcIds: new Set(),
        userSolvedTitles: new Set(),
      });
      expect(proposal).toBeNull();
    });

    it("excludes problems already in catalog or solved by user", async () => {
      const shortfalls: ShortfallSlot[] = [
        {
          weekNumber: 1,
          dayNumber: 1,
          topicName: "intervals",
          targetDifficulty: "MEDIUM",
        },
      ];

      // Merge Intervals is #56. Put it in userSolvedLcIds and verify it is not proposed.
      const proposal = await generateProposalForShortfalls({
        shortfalls,
        catalogPool: [],
        userSolvedLcIds: new Set([56]),
        userSolvedTitles: new Set(["merge intervals"]),
      });

      expect(proposal).not.toBeNull();
      expect(proposal!.problems.some((p) => p.questionNumber === 56)).toBe(false);
      expect(proposal!.problems.some((p) => p.title.toLowerCase() === "merge intervals")).toBe(false);
    });

    it("ramps difficulty appropriately for shortfall slots", async () => {
      const shortfalls: ShortfallSlot[] = [
        {
          weekNumber: 1,
          dayNumber: 1,
          topicName: "intervals",
          targetDifficulty: "EASY",
        },
        {
          weekNumber: 1,
          dayNumber: 2,
          topicName: "intervals",
          targetDifficulty: "MEDIUM",
        },
      ];

      const proposal = await generateProposalForShortfalls({
        shortfalls,
        catalogPool: [],
        userSolvedLcIds: new Set(),
        userSolvedTitles: new Set(),
      });

      expect(proposal).not.toBeNull();
      expect(proposal!.problems.length).toBe(2);
      expect(proposal!.problems[0].dayNumber).toBe(1);
      expect(proposal!.problems[1].dayNumber).toBe(2);
      expect(proposal!.problems[0].difficulty).toBe("EASY");
    });
  });

  describe("Personal problem import and partial failures", () => {
    it("reports partial failures without blocking remaining imports", async () => {
      vi.spyOn(prisma.problem, "findUnique").mockResolvedValue(null);
      vi.spyOn(prisma.problem, "findFirst").mockResolvedValue(null);
      const createProblems = vi.spyOn(prisma.problem, "createMany").mockResolvedValue({ count: 1 });
      vi.spyOn(prisma.catalogProblem, "findUnique").mockResolvedValue(null);

      vi.spyOn(MockLeetCodeClient.prototype, "getProblemByNumber").mockImplementation(async (num: number) => {
        if (num === 999999) {
          throw new Error("Question #999999 could not be found on LeetCode");
        }
        return {
          questionId: num,
          title: `Problem ${num}`,
          titleSlug: `problem-${num}`,
          difficulty: "MEDIUM",
          content: "<p>Description</p>",
          topicTags: ["Array", "#imported-from-leetcode"],
          paidOnly: false,
        };
      });

      const report = await importRoadmapProblems("user-1", [8888, 999999]);
      expect(report.imported).toContain(8888);
      expect(createProblems).toHaveBeenCalledWith(expect.objectContaining({
        data: [expect.objectContaining({ userId: "user-1", leetcodeQuestionId: 8888, status: "UNSOLVED" })],
      }));
      expect(report.failed.length).toBe(1);
      expect(report.failed[0].questionNumber).toBe(999999);
      expect(report.failed[0].reason).toContain("could not be found");
    });

    it("reuses a tracked problem without rewriting its solve status", async () => {
      vi.spyOn(prisma.problem, "findUnique").mockResolvedValue(
        { id: "already-solved" } as Awaited<ReturnType<typeof prisma.problem.findUnique>>,
      );
      const update = vi.spyOn(prisma.problem, "update");
      const create = vi.spyOn(prisma.problem, "createMany");

      const report = await importRoadmapProblems("user-1", [1, 1]);
      expect(report).toEqual({ imported: [], alreadyExisted: [1], failed: [] });
      expect(update).not.toHaveBeenCalled();
      expect(create).not.toHaveBeenCalled();
    });
  });

  describe("Two-Phase Flow & Deterministic Completion", () => {
    it("completes roadmap using enlarged pool without second LLM call", () => {
      const weeklyPlan: RoadmapWeeklyPlan = {
        weeks: [
          {
            weekNumber: 1,
            title: "Week 1",
            focusTopics: ["Arrays & Hashing"],
            rationale: "Foundations",
          },
        ],
      };

      // With an enlarged pool containing problems, scheduleRoadmapProblems finishes deterministically
      const enlargedPool: CatalogProblemItem[] = [
        {
          id: "p1",
          title: "Two Sum",
          difficulty: "EASY",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "Find two numbers",
        },
        {
          id: "p2",
          title: "Contains Duplicate",
          difficulty: "EASY",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "Check duplicates",
        },
        {
          id: "p3",
          title: "Valid Anagram",
          difficulty: "EASY",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "Anagram check",
        },
        {
          id: "p4",
          title: "Group Anagrams",
          difficulty: "MEDIUM",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "Group anagrams",
        },
        {
          id: "p5",
          title: "Top K Frequent Elements",
          difficulty: "MEDIUM",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "Top k elements",
        },
        {
          id: "p6",
          title: "Product of Array Except Self",
          difficulty: "MEDIUM",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "Array product",
        },
        {
          id: "p7",
          title: "Encode and Decode Strings",
          difficulty: "MEDIUM",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "String codec",
        },
        {
          id: "p8",
          title: "Trapping Rain Water",
          difficulty: "HARD",
          topicTags: ["Arrays & Hashing"],
          patternTag: "arrays",
          summary: "Rain water trapping",
        },
      ];

      const res = scheduleRoadmapProblems({
        weeklyPlan,
        catalogPool: enlargedPool,
        level: "beginner",
      });

      expect(res.items).toHaveLength(7);
      expect(res.shortfalls).toHaveLength(0);
      expect(res.limitedTopicsNote).toBeNull();
    });

    it("falls back to creating roadmap with available problems when LeetCode is unreachable", async () => {
      const weeklyPlan: RoadmapWeeklyPlan = {
        weeks: [
          {
            weekNumber: 1,
            title: "Week 1",
            focusTopics: ["Unknown Custom Pattern Without LeetCode Tag"],
            rationale: "Topic drills",
          },
        ],
      };

      const res = scheduleRoadmapProblems({
        weeklyPlan,
        catalogPool: [
          {
            id: "p1",
            title: "Single Problem",
            difficulty: "EASY",
            topicTags: ["Unknown Custom Pattern Without LeetCode Tag"],
            patternTag: "custom",
            summary: "Only one problem",
          },
        ],
        level: "beginner",
      });

      expect(res.shortfalls.length).toBeGreaterThan(0);

      // Sourcing returns null when client cannot resolve topic
      const proposal = await generateProposalForShortfalls({
        shortfalls: res.shortfalls,
        catalogPool: [],
        userSolvedLcIds: new Set(),
        userSolvedTitles: new Set(),
      });
      expect(proposal).toBeNull();
    });
  });
});
