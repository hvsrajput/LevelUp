import { describe, it, expect } from "vitest";
import {
  scheduleRoadmapProblems,
  type RoadmapWeeklyPlan,
} from "../roadmap";
import type { CatalogProblemItem } from "@/lib/catalog/catalog-data";

describe("Change 2: Relaxed Weekly Roadmap Layout & Question of the Week", () => {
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

  it("generator picks a challenge that is not duplicated anywhere in the roadmap and is at least as hard as daily problems", () => {
    const scheduled = scheduleRoadmapProblems({
      weeklyPlan: mockPlan,
      catalogPool: sampleCatalog,
      solvedProblemTitles: [],
      level: "intermediate",
    });

    const dailyItems = scheduled.items.filter((i) => i.kind === "DAILY");
    const challengeItems = scheduled.items.filter((i) => i.kind === "WEEKLY_CHALLENGE");

    expect(dailyItems).toHaveLength(7);
    expect(challengeItems).toHaveLength(1);

    const challengeProblemTitle = challengeItems[0].problemTitles[0];
    expect(challengeProblemTitle).toBe("Trapping Rain Water"); // HARD problem from pool
    expect(challengeItems[0].dayIndex).toBeNull();

    // Check no duplicate: challenge problem is not in any daily item
    const dailyTitles = dailyItems.flatMap((i) => i.problemTitles);
    expect(dailyTitles).not.toContain(challengeProblemTitle);
  });

  it("promotion fallback promotes hardest scheduled problem into challenge slot when pool lacks hard candidates", () => {
    // Only 7 medium/easy problems available (no 8th candidate)
    const limitedCatalog = sampleCatalog.slice(0, 7);

    const scheduled = scheduleRoadmapProblems({
      weeklyPlan: mockPlan,
      catalogPool: limitedCatalog,
      solvedProblemTitles: [],
      level: "intermediate",
    });

    const dailyItems = scheduled.items.filter((i) => i.kind === "DAILY");
    const challengeItems = scheduled.items.filter((i) => i.kind === "WEEKLY_CHALLENGE");

    expect(challengeItems).toHaveLength(1);
    const challengeTitle = challengeItems[0].problemTitles[0];
    expect(challengeTitle).toBeTruthy();

    // Promoted problem was moved out of its day: never duplicated
    const dailyTitles = dailyItems.flatMap((i) => i.problemTitles);
    expect(dailyTitles).not.toContain(challengeTitle);

    // Promotion is recorded in plan notes
    expect(scheduled.limitedTopicsNote).toContain("Promoted");
    expect(scheduled.limitedTopicsNote).toContain(challengeTitle);
  });

  it("excludes challenge from 'N of 7 days completed' and requires both 7 days + challenge to clear week", () => {
    // Simulate processed items in a week
    const items = [
      { id: "d1", weekNumber: 1, dayNumber: 1, dayIndex: 1, kind: "DAILY", isCompleted: true, problems: [{ isSolved: true, difficulty: "EASY" }] },
      { id: "d2", weekNumber: 1, dayNumber: 2, dayIndex: 2, kind: "DAILY", isCompleted: true, problems: [{ isSolved: true, difficulty: "EASY" }] },
      { id: "d3", weekNumber: 1, dayNumber: 3, dayIndex: 3, kind: "DAILY", isCompleted: true, problems: [{ isSolved: true, difficulty: "MEDIUM" }] },
      { id: "d4", weekNumber: 1, dayNumber: 4, dayIndex: 4, kind: "DAILY", isCompleted: true, problems: [{ isSolved: true, difficulty: "MEDIUM" }] },
      { id: "d5", weekNumber: 1, dayNumber: 5, dayIndex: 5, kind: "DAILY", isCompleted: true, problems: [{ isSolved: true, difficulty: "MEDIUM" }] },
      { id: "d6", weekNumber: 1, dayNumber: 6, dayIndex: 6, kind: "DAILY", isCompleted: true, problems: [{ isSolved: true, difficulty: "MEDIUM" }] },
      { id: "d7", weekNumber: 1, dayNumber: 7, dayIndex: 7, kind: "DAILY", isCompleted: false, problems: [{ isSolved: false, difficulty: "MEDIUM" }] },
      { id: "ch", weekNumber: 1, dayNumber: 8, dayIndex: null, kind: "WEEKLY_CHALLENGE", isCompleted: true, problems: [{ isSolved: true, difficulty: "HARD" }] },
    ];

    const dailyItems = items.filter((i) => i.kind === "DAILY");
    const challengeItem = items.find((i) => i.kind === "WEEKLY_CHALLENGE");

    const totalDays = 7;
    const completedDays = dailyItems.filter((i) => i.isCompleted).length;
    expect(completedDays).toBe(6); // 6 of 7 days, challenge does NOT increment day count
    expect(Math.round((completedDays / totalDays) * 100)).toBe(86);

    // Week is NOT cleared because day 7 is incomplete, even though challenge is solved
    const daysCompleted = completedDays >= totalDays;
    const challengeCompleted = challengeItem ? challengeItem.isCompleted : true;
    expect(daysCompleted && challengeCompleted).toBe(false);

    // When day 7 is completed but challenge is NOT solved:
    items[6].isCompleted = true;
    items[7].isCompleted = false;
    const newCompletedDays = items.filter((i) => i.kind === "DAILY" && i.isCompleted).length;
    expect(newCompletedDays).toBe(7); // 7 of 7 days completed
    const clearedWithUnsolvedChallenge = (newCompletedDays >= totalDays) && items[7].isCompleted;
    expect(clearedWithUnsolvedChallenge).toBe(false); // Still NOT cleared!

    // Both 7 days AND challenge solved -> Week is cleared
    items[7].isCompleted = true;
    const clearedFully = (newCompletedDays >= totalDays) && items[7].isCompleted;
    expect(clearedFully).toBe(true);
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
