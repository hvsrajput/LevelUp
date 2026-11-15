/* eslint-disable @typescript-eslint/no-explicit-any */
// =============================================================================
// Tests: Unsolved Catalog Service Helper (Change 2)
// =============================================================================

import { describe, it, expect, vi, beforeEach } from "vitest";
import { getUnsolvedCatalogForUser } from "../service";
import { prisma } from "@/lib/prisma";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    problem: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    catalogProblem: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
    $queryRawUnsafe: vi.fn(),
  },
}));

describe("Change 2: getUnsolvedCatalogForUser", () => {
  const prismaMock = vi.mocked(prisma);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("excludes solved problems for the current user", async () => {
    // User 1 has solved Two Sum (lc: 1) and Contains Duplicate (lc: 217)
    (prismaMock.problem.findMany as any).mockResolvedValueOnce([
      {
        id: "p1",
        shortCode: "two-sum-code",
        catalogProblemId: null,
        leetcodeQuestionId: 1,
        title: "Two Sum",
        status: "SOLVED",
      },
      {
        id: "p2",
        shortCode: "contains-dup-code",
        catalogProblemId: null,
        leetcodeQuestionId: 217,
        title: "Contains Duplicate",
        status: "SOLVED",
      },
    ]);

    const result = await getUnsolvedCatalogForUser("user-1", { limit: 100 }, 1);

    const titles = result.problems.map((p) => p.title);
    expect(titles).not.toContain("Two Sum");
    expect(titles).not.toContain("Contains Duplicate");
    expect(result.total).toBeLessThan(66);
  });

  it("includes tracked-unsolved problems with isTracked: true and trackedProblemId", async () => {
    // User 1 has attempted Valid Anagram (lc: 242)
    (prismaMock.problem.findMany as any).mockResolvedValueOnce([
      {
        id: "prob-anagram-id",
        shortCode: "valid-anagram-code",
        catalogProblemId: null,
        leetcodeQuestionId: 242,
        title: "Valid Anagram",
        status: "ATTEMPTED",
      },
    ]);

    const result = await getUnsolvedCatalogForUser("user-1", { search: "Valid Anagram" }, 1);

    expect(result.problems.length).toBeGreaterThan(0);
    const anagram = result.problems.find((p) => p.title === "Valid Anagram");
    expect(anagram).toBeDefined();
    expect(anagram?.isTracked).toBe(true);
    expect(anagram?.trackedProblemId).toBe("valid-anagram-code");
  });

  it("guarantees count matches the list and handles pagination accurately", async () => {
    (prismaMock.problem.findMany as any).mockResolvedValueOnce([]);

    const pageSize = 10;
    const page1 = await getUnsolvedCatalogForUser("user-clean", { limit: pageSize }, 1);
    expect(page1.problems.length).toBe(10);
    expect(page1.page).toBe(1);
    expect(page1.pageSize).toBe(10);
    expect(page1.totalPages).toBe(Math.ceil(page1.total / pageSize));

    (prismaMock.problem.findMany as any).mockResolvedValueOnce([]);
    const page2 = await getUnsolvedCatalogForUser("user-clean", { limit: pageSize }, 2);
    expect(page2.problems.length).toBe(10);
    expect(page2.page).toBe(2);

    // Problems on page 1 and page 2 must be different
    const p1Titles = new Set(page1.problems.map((p) => p.title));
    for (const p of page2.problems) {
      expect(p1Titles.has(p.title)).toBe(false);
    }
  });

  it("ensures another user's solved problems do not affect this user's catalog", async () => {
    // User A has solved "3Sum" (lc: 15)
    (prismaMock.problem.findMany as any).mockResolvedValueOnce([
      {
        id: "p-3sum",
        shortCode: "3sum-code",
        catalogProblemId: null,
        leetcodeQuestionId: 15,
        title: "3Sum",
        status: "SOLVED",
      },
    ]);

    const userAResult = await getUnsolvedCatalogForUser("user-a", { search: "3Sum" }, 1);
    expect(userAResult.problems.some((p) => p.title === "3Sum")).toBe(false);

    // User B has NOT solved "3Sum" (no problems solved)
    (prismaMock.problem.findMany as any).mockResolvedValueOnce([]);

    const userBResult = await getUnsolvedCatalogForUser("user-b", { search: "3Sum" }, 1);
    expect(userBResult.problems.some((p) => p.title === "3Sum")).toBe(true);
    const threeSum = userBResult.problems.find((p) => p.title === "3Sum");
    expect(threeSum?.isTracked).toBe(false);
  });
});
