import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  resolveSingleTitleWithLeetCode,
  resolveTitlesChunk,
  clearResolutionCacheForTesting,
} from "../leetcode-resolver";
import { MockLeetCodeClient } from "@/lib/leetcode/client";

describe("LeetCode Title Resolver & 24h Caching", () => {
  beforeEach(() => {
    clearResolutionCacheForTesting();
    vi.restoreAllMocks();
  });

  it("resolves an exact title via slug to 'to-import' candidate", async () => {
    const res = await resolveSingleTitleWithLeetCode("Maximum Subarray");
    expect(res.status).toBe("to-import");
    expect(res.problem).toBeDefined();
    expect(res.problem?.questionNumber).toBe(53);
    expect(res.problem?.title).toBe("Maximum Subarray");
    expect(res.problem?.difficulty).toBe("MEDIUM");
  });

  it("resolves via search when slug does not directly match but search finds exact normalized title", async () => {
    vi.spyOn(MockLeetCodeClient.prototype, "getProblemBySlug").mockResolvedValue(null);
    vi.spyOn(MockLeetCodeClient.prototype, "searchProblems").mockResolvedValue([
      {
        questionId: 15,
        title: "3Sum",
        titleSlug: "3sum",
        difficulty: "MEDIUM",
        paidOnly: false,
        topicTags: ["Array", "Two Pointers"],
      },
      {
        questionId: 16,
        title: "3Sum Closest",
        titleSlug: "3sum-closest",
        difficulty: "MEDIUM",
        paidOnly: false,
        topicTags: ["Array"],
      },
    ]);

    const res = await resolveSingleTitleWithLeetCode("3Sum");
    expect(res.status).toBe("to-import");
    expect(res.problem?.questionNumber).toBe(15);
  });

  it("returns 'ambiguous' with up to 3 candidates when keyword search finds multiple candidates without exact match", async () => {
    vi.spyOn(MockLeetCodeClient.prototype, "getProblemBySlug").mockResolvedValue(null);
    vi.spyOn(MockLeetCodeClient.prototype, "searchProblems").mockResolvedValue([
      {
        questionId: 15,
        title: "3Sum",
        titleSlug: "3sum",
        difficulty: "MEDIUM",
        paidOnly: false,
        topicTags: ["Array"],
      },
      {
        questionId: 16,
        title: "3Sum Closest",
        titleSlug: "3sum-closest",
        difficulty: "MEDIUM",
        paidOnly: false,
        topicTags: ["Array"],
      },
      {
        questionId: 18,
        title: "4Sum",
        titleSlug: "4sum",
        difficulty: "MEDIUM",
        paidOnly: false,
        topicTags: ["Array"],
      },
    ]);

    const res = await resolveSingleTitleWithLeetCode("Sum Problems");
    expect(res.status).toBe("ambiguous");
    expect(res.candidates).toBeDefined();
    expect(res.candidates?.length).toBeLessThanOrEqual(3);
    expect(res.candidates?.[0].title).toBe("3Sum");
  });

  it("returns 'not-found' with up to 3 suggestions when no candidates match", async () => {
    vi.spyOn(MockLeetCodeClient.prototype, "getProblemBySlug").mockResolvedValue(null);
    vi.spyOn(MockLeetCodeClient.prototype, "searchProblems").mockResolvedValue([]);

    const res = await resolveSingleTitleWithLeetCode("Completely Nonexistent Question XYZ");
    expect(res.status).toBe("not-found");
    expect(res.suggestions).toBeDefined();
    expect(res.suggestions?.length).toBeLessThanOrEqual(3);
  });

  it("detects paid-only problems and marks status as 'paid-only'", async () => {
    vi.spyOn(MockLeetCodeClient.prototype, "getProblemBySlug").mockResolvedValue(null);
    vi.spyOn(MockLeetCodeClient.prototype, "searchProblems").mockResolvedValue([
      {
        questionId: 253,
        title: "Meeting Rooms II",
        titleSlug: "meeting-rooms-ii",
        difficulty: "MEDIUM",
        paidOnly: true,
        topicTags: ["Intervals"],
      },
    ]);

    const res = await resolveSingleTitleWithLeetCode("Meeting Rooms II");
    expect(res.status).toBe("paid-only");
    expect(res.problem?.paidOnly).toBe(true);
  });

  it("uses 24-hour cache and avoids repeated network calls", async () => {
    const slugSpy = vi.spyOn(MockLeetCodeClient.prototype, "getProblemBySlug");

    // First call
    const firstRes = await resolveSingleTitleWithLeetCode("Two Sum");
    expect(firstRes.status).toBe("to-import");
    expect(slugSpy).toHaveBeenCalledTimes(1);

    // Second call for same title should hit cache
    const secondRes = await resolveSingleTitleWithLeetCode("Two Sum");
    expect(secondRes.status).toBe("to-import");
    expect(slugSpy).toHaveBeenCalledTimes(1); // Not called again!
  });

  it("resolves chunks of titles with concurrency 3", async () => {
    const titles = [
      "Maximum Subarray",
      "Two Sum",
      "Valid Anagram",
      "Invert Binary Tree",
      "Climbing Stairs",
    ];

    const results = await resolveTitlesChunk(titles, 3);
    expect(results.length).toBe(5);
    for (const r of results) {
      expect(r.normalizedTitle).toBeDefined();
      expect(r.status).toBeDefined();
    }
  });
});
