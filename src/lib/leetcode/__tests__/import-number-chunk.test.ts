/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    problem: {
      findFirst: vi.fn(),
      upsert: vi.fn(),
      create: vi.fn(),
    },
    topic: {
      upsert: vi.fn(),
    },
    topicOnProblem: {
      create: vi.fn(),
    },
    catalogProblem: {
      upsert: vi.fn(),
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

const mockClient = {
  getProblemByNumber: vi.fn(),
  getProblemBySlug: vi.fn(),
  verifyUsername: vi.fn(),
  getRecentSubmissions: vi.fn(),
  getProblemsByTag: vi.fn(),
};

vi.mock("@/lib/leetcode/client", () => ({
  getLeetCodeClient: () => mockClient,
}));

import {
  importProblemNumbersChunk,
  clearImportRateLimitsForTesting,
} from "../sync-service";

describe("importProblemNumbersChunk", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearImportRateLimitsForTesting();
  });

  it("rejects chunks with more than 5 numbers", async () => {
    await expect(
      importProblemNumbersChunk("user-1", [1, 2, 3, 4, 5, 6])
    ).rejects.toThrow("at most 5");
  });

  it("skips already tracked problems without calling LeetCode", async () => {
    prismaMock.problem.findFirst.mockResolvedValueOnce({
      id: "prob-1",
      title: "Two Sum",
      difficulty: "EASY",
      shortCode: "sc123",
    });

    const report = await importProblemNumbersChunk("user-1", [1]);

    expect(prismaMock.problem.findFirst).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        leetcodeQuestionId: 1,
      },
      select: {
        id: true,
        title: true,
        difficulty: true,
        shortCode: true,
      },
    });

    // Client should NOT have been called
    expect(mockClient.getProblemByNumber).not.toHaveBeenCalled();

    expect(report.results).toHaveLength(1);
    expect(report.results[0]).toEqual({
      questionNumber: 1,
      title: "Two Sum",
      difficulty: "EASY",
      outcome: "ALREADY_TRACKED",
      shortCode: "sc123",
      reason: "Already in your problem tracker",
    });
  });

  it("skips paid-only problems and reports PAID_ONLY", async () => {
    prismaMock.problem.findFirst.mockResolvedValueOnce(null);

    mockClient.getProblemByNumber.mockResolvedValueOnce({
      questionId: 159,
      title: "Longest Substring with At Most Two Distinct Characters",
      titleSlug: "longest-substring-with-at-most-two-distinct-characters",
      difficulty: "MEDIUM",
      topicTags: ["Hash Table", "String", "Sliding Window"],
      content: "Paid problem content",
      paidOnly: true,
    });

    const report = await importProblemNumbersChunk("user-1", [159]);

    expect(mockClient.getProblemByNumber).toHaveBeenCalledWith(159);
    expect(prismaMock.problem.upsert).not.toHaveBeenCalled();

    expect(report.results).toHaveLength(1);
    expect(report.results[0]).toEqual({
      questionNumber: 159,
      title: "Longest Substring with At Most Two Distinct Characters",
      difficulty: "MEDIUM",
      outcome: "PAID_ONLY",
      reason: "Paid-only problem on LeetCode",
    });
  });

  it("handles NOT_FOUND when problem does not exist on LeetCode", async () => {
    prismaMock.problem.findFirst.mockResolvedValueOnce(null);
    mockClient.getProblemByNumber.mockResolvedValueOnce(null);

    const report = await importProblemNumbersChunk("user-1", [99999]);

    expect(report.results).toHaveLength(1);
    expect(report.results[0].outcome).toBe("NOT_FOUND");
    expect(report.results[0].questionNumber).toBe(99999);
  });

  it("imports valid problem idempotently with topic and catalog upsert", async () => {
    prismaMock.problem.findFirst.mockResolvedValueOnce(null);

    mockClient.getProblemByNumber.mockResolvedValueOnce({
      questionId: 15,
      title: "3Sum",
      titleSlug: "3sum",
      difficulty: "MEDIUM",
      topicTags: ["Array", "Two Pointers", "Sorting"],
      content: "Given an integer array nums...",
      paidOnly: false,
    });

    prismaMock.problem.upsert.mockResolvedValueOnce({
      id: "prob-15",
      title: "3Sum",
      difficulty: "MEDIUM",
      shortCode: "3sum-sc",
    });

    prismaMock.topic.upsert.mockResolvedValue({ id: "topic-1" });
    prismaMock.topicOnProblem.create.mockResolvedValue({} as any);
    prismaMock.catalogProblem.upsert.mockResolvedValue({ id: "cat-15" } as any);

    const report = await importProblemNumbersChunk("user-1", [15]);

    expect(report.results).toHaveLength(1);
    expect(report.results[0]).toEqual({
      questionNumber: 15,
      title: "3Sum",
      difficulty: "MEDIUM",
      outcome: "IMPORTED",
      shortCode: "3sum-sc",
    });

    expect(prismaMock.problem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId_leetcodeQuestionId: {
            userId: "user-1",
            leetcodeQuestionId: 15,
          },
        },
      })
    );
  });

  it("handles partial failure across multiple numbers in one chunk", async () => {
    // 3 numbers: 1 (already tracked), 99999 (not found), 15 (imported)
    prismaMock.problem.findFirst
      .mockResolvedValueOnce({
        id: "prob-1",
        title: "Two Sum",
        difficulty: "EASY",
        shortCode: "sc-1",
      }) // #1
      .mockResolvedValueOnce(null) // #99999
      .mockResolvedValueOnce(null); // #15

    mockClient.getProblemByNumber
      .mockResolvedValueOnce(null) // #99999
      .mockResolvedValueOnce({
        questionId: 15,
        title: "3Sum",
        titleSlug: "3sum",
        difficulty: "MEDIUM",
        topicTags: ["Array"],
        content: "Content...",
        paidOnly: false,
      }); // #15

    prismaMock.problem.upsert.mockResolvedValueOnce({
      id: "prob-15",
      title: "3Sum",
      difficulty: "MEDIUM",
      shortCode: "sc-15",
    });
    prismaMock.topic.upsert.mockResolvedValue({ id: "top-1" });
    prismaMock.catalogProblem.upsert.mockResolvedValue({} as any);

    const report = await importProblemNumbersChunk("user-1", [1, 99999, 15]);

    expect(report.results).toHaveLength(3);
    expect(report.results[0].outcome).toBe("ALREADY_TRACKED");
    expect(report.results[1].outcome).toBe("NOT_FOUND");
    expect(report.results[2].outcome).toBe("IMPORTED");
  });

  it("allows retrying only failed numbers", async () => {
    // Simulate first run failing for #42 due to network error
    prismaMock.problem.findFirst.mockResolvedValueOnce(null);
    mockClient.getProblemByNumber.mockRejectedValueOnce(new Error("LeetCode 502 Bad Gateway"));

    const initialReport = await importProblemNumbersChunk("user-1", [42]);
    expect(initialReport.results[0].outcome).toBe("FAILED");
    expect(initialReport.results[0].reason).toContain("502");

    // Retry only failed: mock succeeds on retry
    prismaMock.problem.findFirst.mockResolvedValueOnce(null);
    mockClient.getProblemByNumber.mockResolvedValueOnce({
      questionId: 42,
      title: "Trapping Rain Water",
      titleSlug: "trapping-rain-water",
      difficulty: "HARD",
      topicTags: ["Array", "Two Pointers"],
      content: "Water trapping content",
      paidOnly: false,
    });
    prismaMock.problem.upsert.mockResolvedValueOnce({
      id: "prob-42",
      title: "Trapping Rain Water",
      difficulty: "HARD",
      shortCode: "sc-42",
    });

    const retryReport = await importProblemNumbersChunk("user-1", [42]);
    expect(retryReport.results[0].outcome).toBe("IMPORTED");
    expect(retryReport.results[0].title).toBe("Trapping Rain Water");
  });

  it("enforces per-user rate limiting", async () => {
    // Simulate 30 calls for user-1
    for (let i = 0; i < 30; i++) {
      prismaMock.problem.findFirst.mockResolvedValueOnce({
        id: `p-${i}`,
        title: `Prob ${i}`,
        difficulty: "EASY",
      });
      await importProblemNumbersChunk("user-rate", [i + 1]);
    }

    // 31st call must throw rate limit error
    await expect(
      importProblemNumbersChunk("user-rate", [999])
    ).rejects.toThrow("Rate limit reached");
  });

  it("ensures idempotency when running the same list twice", async () => {
    // First run: not tracked yet, fetched and upserted
    prismaMock.problem.findFirst.mockResolvedValueOnce(null);
    mockClient.getProblemByNumber.mockResolvedValueOnce({
      questionId: 1,
      title: "Two Sum",
      titleSlug: "two-sum",
      difficulty: "EASY",
      topicTags: ["Array", "Hash Table"],
      content: "Given an array...",
      paidOnly: false,
    });
    prismaMock.problem.upsert.mockResolvedValueOnce({
      id: "prob-1",
      title: "Two Sum",
      difficulty: "EASY",
      shortCode: "two-sum-sc",
    });

    const report1 = await importProblemNumbersChunk("user-idem", [1]);
    expect(report1.results[0].outcome).toBe("IMPORTED");

    // Second run (e.g. double-click or re-run): DB now finds it
    prismaMock.problem.findFirst.mockResolvedValueOnce({
      id: "prob-1",
      title: "Two Sum",
      difficulty: "EASY",
      shortCode: "two-sum-sc",
    });

    const report2 = await importProblemNumbersChunk("user-idem", [1]);
    expect(report2.results[0].outcome).toBe("ALREADY_TRACKED");
    expect(mockClient.getProblemByNumber).toHaveBeenCalledTimes(1); // Not called on second run
  });
});
