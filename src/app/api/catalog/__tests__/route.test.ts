import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockResolvedValue(null),
}));

import { GET } from "../route";
import {
  clearInMemoryChallengeStoreForTesting,
  clearTopUpLocksForTesting,
  runWeeklyCatalogTopUp,
} from "@/lib/catalog/weekly-challenge";

describe("Catalog Route Handler (Feature 1: Weekly Set)", () => {
  beforeEach(() => {
    clearInMemoryChallengeStoreForTesting();
    clearTopUpLocksForTesting();
  });

  it("returns weekly challenges set with fast response, and fills 14 after top-up", async () => {
    const req = new Request("http://localhost:3000/api/catalog");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.problems).toBeDefined();
    // GET returns immediately without awaiting LeetCode (12 from initial pool)
    expect(json.problems.length).toBe(12);
    expect(json.note).toContain("Showing 12 of 14 this week; the rest will appear shortly.");

    // Run top-up (simulating background after() execution)
    await runWeeklyCatalogTopUp({
      userId: "anonymous",
      weekStart: json.weekStart,
    });

    const resAfterTopUp = await GET(req);
    const jsonAfter = await resAfterTopUp.json();
    expect(jsonAfter.problems.length).toBe(14);
    expect(jsonAfter.note).toBeNull();

    interface ChallengeItem {
      difficulty: string;
    }

    const easy = jsonAfter.problems.filter((p: ChallengeItem) => p.difficulty === "EASY");
    const medium = jsonAfter.problems.filter((p: ChallengeItem) => p.difficulty === "MEDIUM");
    const hard = jsonAfter.problems.filter((p: ChallengeItem) => p.difficulty === "HARD");

    expect(easy.length).toBe(4);
    expect(medium.length).toBe(4);
    expect(hard.length).toBe(6);
  });

  it("filters weekly challenges by difficulty", async () => {
    const req = new Request("http://localhost:3000/api/catalog?difficulty=EASY");
    const res = await GET(req);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.problems.length).toBe(4);
    for (const p of json.problems) {
      expect(p.difficulty).toBe("EASY");
    }
  });
});
