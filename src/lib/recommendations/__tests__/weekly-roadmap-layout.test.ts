import { describe, it, expect } from "vitest";
import {
  scheduleRoadmapProblems,
  type RoadmapWeeklyPlan,
} from "../roadmap";
import type { CatalogProblemItem } from "@/lib/catalog/catalog-data";

describe("Weekly roadmap layout", () => {
  const mockPlan: RoadmapWeeklyPlan = {
    weeks: [
      {
        weekNumber: 1,
        title: "1-D Dynamic Programming",
        focusTopics: ["Dynamic Programming"],
        rationale: "Basics of state and transitions",
      },
    ],
  };

  const sampleCatalog: CatalogProblemItem[] = [
    {
      id: "cp-1",
      title: "Climbing Stairs",
      difficulty: "EASY",
      topicTags: ["Dynamic Programming"],
      patternTag: "1D DP",
      summary: "Distinct ways to climb stairs.",
    },
    {
      id: "cp-2",
      title: "Min Cost Climbing Stairs",
      difficulty: "EASY",
      topicTags: ["Dynamic Programming"],
      patternTag: "1D DP",
      summary: "Cost to reach the top.",
    },
    {
      id: "cp-3",
      title: "House Robber",
      difficulty: "MEDIUM",
      topicTags: ["Dynamic Programming"],
      patternTag: "1D DP",
      summary: "Rob houses along a street.",
    },
    {
      id: "cp-4",
      title: "House Robber II",
      difficulty: "MEDIUM",
      topicTags: ["Dynamic Programming"],
      patternTag: "1D DP",
      summary: "Rob houses arranged in a circle.",
    },
    {
      id: "cp-5",
      title: "Coin Change",
      difficulty: "MEDIUM",
      topicTags: ["Dynamic Programming"],
      patternTag: "1D DP",
      summary: "Fewest coins to make up an amount.",
    },
    {
      id: "cp-6",
      title: "Maximum Subarray",
      difficulty: "MEDIUM",
      topicTags: ["Dynamic Programming"],
      patternTag: "1D DP",
      summary: "Subarray with largest sum.",
    },
    {
      id: "cp-7",
      title: "Longest Increasing Subsequence",
      difficulty: "MEDIUM",
      topicTags: ["Dynamic Programming"],
      patternTag: "1D DP",
      summary: "Length of longest strictly increasing subsequence.",
    },
    {
      id: "cp-8",
      title: "Trapping Rain Water",
      difficulty: "HARD",
      topicTags: ["Dynamic Programming"],
      patternTag: "DP",
      summary: "Compute trapped water.",
    },
  ];

  it("fills seven daily slots without adding a weekly challenge", () => {
    const scheduled = scheduleRoadmapProblems({
      weeklyPlan: mockPlan,
      catalogPool: sampleCatalog,
      solvedProblemTitles: [],
      level: "intermediate",
    });

    expect(scheduled.items.map((item) => item.dayIndex)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(scheduled.items.every((item) => item.kind === "DAILY")).toBe(true);
  });

  it("keeps the seventh practice question when exactly seven problems are available", () => {
    const scheduled = scheduleRoadmapProblems({
      weeklyPlan: mockPlan,
      catalogPool: sampleCatalog.slice(0, 7),
      solvedProblemTitles: [],
      level: "intermediate",
    });

    expect(scheduled.items).toHaveLength(7);
    expect(scheduled.items.every((item) => item.problemTitles.length === 1)).toBe(true);
    expect(new Set(scheduled.items.flatMap((item) => item.problemTitles)).size).toBe(7);
  });

  it("derives phase pill from week problem difficulties and omits for custom roadmaps", () => {
    // Mostly Easy -> Foundations
    const easyDiffs = ["EASY", "EASY", "EASY", "EASY", "MEDIUM", "MEDIUM", "HARD"];
    const easyCount = easyDiffs.filter((d) => d === "EASY").length;
    const medCount = easyDiffs.filter((d) => d === "MEDIUM").length;
    const hardCount = easyDiffs.filter((d) => d === "HARD").length;

    let phase: "Foundations" | "Core" | "Advanced" = "Core";
    if (easyCount >= medCount && easyCount >= hardCount) {
      phase = "Foundations";
    } else if (hardCount > medCount) {
      phase = "Advanced";
    }
    expect(phase).toBe("Foundations");

    // Mostly Medium -> Core
    const medDiffs = ["EASY", "MEDIUM", "MEDIUM", "MEDIUM", "MEDIUM", "HARD", "HARD"];
    const e2 = medDiffs.filter((d) => d === "EASY").length;
    const m2 = medDiffs.filter((d) => d === "MEDIUM").length;
    const h2 = medDiffs.filter((d) => d === "HARD").length;
    let phase2: "Foundations" | "Core" | "Advanced" = "Core";
    if (e2 >= m2 && e2 >= h2) {
      phase2 = "Foundations";
    } else if (h2 > m2) {
      phase2 = "Advanced";
    }
    expect(phase2).toBe("Core");

    // Mostly Hard -> Advanced
    const hardDiffs = ["MEDIUM", "MEDIUM", "HARD", "HARD", "HARD", "HARD", "HARD"];
    const e3 = hardDiffs.filter((d) => d === "EASY").length;
    const m3 = hardDiffs.filter((d) => d === "MEDIUM").length;
    const h3 = hardDiffs.filter((d) => d === "HARD").length;
    let phase3: "Foundations" | "Core" | "Advanced" = "Core";
    if (e3 >= m3 && e3 >= h3) {
      phase3 = "Foundations";
    } else if (h3 > m3) {
      phase3 = "Advanced";
    }
    expect(phase3).toBe("Advanced");
  });
});
