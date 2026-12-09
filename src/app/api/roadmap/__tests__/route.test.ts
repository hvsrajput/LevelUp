/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: vi.fn(),
    roadmap: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    roadmapItem: {
      createMany: vi.fn(),
      updateMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    problem: {
      findMany: vi.fn(),
      createMany: vi.fn(),
    },
    catalogProblem: { findMany: vi.fn() },
  },
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { GET, POST } from "../route";
import { POST as saveCustom } from "../custom/route";
import { addDays, getTodayInTimezone } from "@/lib/date";

const authMock = vi.mocked(auth);
const prismaMock = vi.mocked(prisma, { deep: true });

describe("Roadmap API Route Handlers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prismaMock.$transaction as any).mockImplementation((work: any) =>
      Array.isArray(work) ? Promise.all(work) : work(prisma)
    );
    prismaMock.problem.findMany.mockResolvedValue([]);
    prismaMock.catalogProblem.findMany.mockResolvedValue([]);
    prismaMock.problem.createMany.mockResolvedValue({ count: 0 });
    prismaMock.user.findUnique.mockResolvedValue(null);
  });

  describe("GET /api/roadmap", () => {
    it("returns 401 when unauthenticated", async () => {
      authMock.mockResolvedValueOnce(null as any);
      const res = await GET();
      expect(res.status).toBe(401);
    });

    it("returns user roadmap with progress when authenticated", async () => {
      authMock.mockResolvedValueOnce({
        user: { id: "user-1" },
      } as any);

      (prismaMock.roadmap.findFirst as any).mockResolvedValueOnce({
        id: "road-1",
        title: "Full DSA Master Plan",
        goal: "Full DSA",
        level: "intermediate",
        timeline: "8 weeks",
        createdAt: new Date(),
        updatedAt: new Date(),
        items: [
          {
            id: "item-1",
            weekNumber: 1,
            dayNumber: 1,
            scheduledDate: "2026-10-30",
            topicName: "Arrays",
            concept: "Two Sum",
            problemIds: ["Two Sum"],
            isCompleted: true,
            order: 1,
          },
        ],
      });
      (prismaMock.problem.findMany as any).mockResolvedValueOnce([
        {
          id: "p1",
          title: "Two Sum",
          difficulty: "EASY",
          status: "SOLVED",
          solvedDay: "2026-10-30",
        },
      ]);

      const res = await GET();
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.roadmap.progress.percentage).toBe(100);
      expect(json.roadmap.weeks).toHaveLength(1);
    });

    it("links a legacy catalog entry to Problems and dates the first unfinished custom day", async () => {
      authMock.mockResolvedValueOnce({ user: { id: "legacy-user" } } as any);
      prismaMock.user.findUnique.mockResolvedValueOnce({ timezone: "UTC" } as any);
      const today = getTodayInTimezone("UTC");
      const yesterday = addDays(today, -1);
      prismaMock.roadmap.findFirst.mockResolvedValueOnce({
        id: "legacy-roadmap", source: "CUSTOM",
        items: [
          { id: "day-1", weekNumber: 1, dayNumber: 1, dayIndex: 1, order: 1,
            kind: "DAILY", scheduledDate: yesterday, problemIds: ["Two Sum"], isCompleted: true },
          { id: "day-2", weekNumber: 1, dayNumber: 2, dayIndex: 2, order: 2,
            kind: "DAILY", scheduledDate: null, problemIds: ["catalog-1480"], isCompleted: false },
          { id: "challenge", weekNumber: 1, dayNumber: 8, order: 8,
            kind: "WEEKLY_CHALLENGE", scheduledDate: today, problemIds: ["Old weekly challenge"] },
        ],
      } as any);
      prismaMock.catalogProblem.findMany.mockResolvedValueOnce([{
        id: "catalog-1480", title: "Running Sum of 1d Array", slug: "running-sum-of-1d-array",
        leetcodeQuestionId: 1480, difficulty: "EASY", summary: "Build a running sum.",
      }] as any);
      prismaMock.problem.findMany
        .mockResolvedValueOnce([{ id: "tracked-solved", title: "Two Sum", status: "SOLVED",
          difficulty: "EASY", solvedDay: yesterday }] as any)
        .mockResolvedValueOnce([{ id: "tracked-1480", title: "Running Sum of 1d Array",
          titleSlug: "running-sum-of-1d-array", leetcodeQuestionId: 1480,
          difficulty: "EASY", status: "UNSOLVED" }] as any);

      const response = await GET();
      expect(response.status).toBe(200);
      const { roadmap } = await response.json();
      expect(roadmap.todayItems).toEqual([expect.objectContaining({
        id: "day-2", scheduledDate: today,
        problems: [expect.objectContaining({ userProblemId: "tracked-1480", isSolved: false })],
      })]);
      expect(roadmap.weeks[0].items[0]).toMatchObject({
        id: "day-1", scheduledDate: yesterday, isCompleted: true,
      });
      expect(roadmap.progress).toMatchObject({ completedDays: 1, totalDays: 2 });
      expect(prismaMock.problem.createMany).toHaveBeenCalledWith(expect.objectContaining({
        data: [expect.objectContaining({ userId: "legacy-user", leetcodeQuestionId: 1480, status: "UNSOLVED" })],
        skipDuplicates: true,
      }));
      expect(prismaMock.roadmapItem.updateMany).toHaveBeenCalledWith({
        where: { id: "day-2", scheduledDate: null },
        data: { scheduledDate: today, problemIds: ["tracked-1480"], isCompleted: false },
      });
    });
  });

  it("saves a new custom roadmap against a normal Problem record on the user's local date", async () => {
    authMock.mockResolvedValueOnce({ user: { id: "custom-user" } } as any);
    const tracked = { id: "existing-problem", title: "Two Sum", status: "ATTEMPTED",
      titleSlug: "two-sum", difficulty: "EASY", leetcodeQuestionId: 1 };
    prismaMock.problem.findMany.mockResolvedValue([tracked] as any);
    prismaMock.user.findUnique.mockResolvedValue({ timezone: "Pacific/Honolulu" } as any);
    prismaMock.roadmap.create.mockResolvedValueOnce({ id: "custom-roadmap" } as any);
    let items: unknown = [];
    (prismaMock.roadmapItem.createMany as any).mockImplementationOnce(async ({ data }: any) => {
      items = data.map((item: any) => ({ ...item, id: "new-day" }));
      return { count: data.length };
    });
    (prismaMock.roadmap.findFirst as any).mockImplementationOnce(async () => ({
      id: "custom-roadmap", source: "CUSTOM", items,
    }));

    const response = await saveCustom(new Request("http://localhost/api/roadmap/custom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Week 1\nDay 1\n#1 Two Sum" }),
    }));
    expect(response.status).toBe(201);
    const { roadmap } = await response.json();
    expect(roadmap.todayItems[0]).toMatchObject({
      scheduledDate: getTodayInTimezone("Pacific/Honolulu"),
      problemIds: ["existing-problem"],
      problems: [{ userProblemId: "existing-problem", url: "https://leetcode.com/problems/two-sum/" }],
    });
    expect(prismaMock.problem.createMany).not.toHaveBeenCalled();
  });

  describe("POST /api/roadmap", () => {
    it("validates input payload", async () => {
      authMock.mockResolvedValueOnce({
        user: { id: "user-1" },
      } as any);

      const req = new Request("http://localhost:3000/api/roadmap", {
        method: "POST",
        body: JSON.stringify({ goal: "DP", level: "invalid", timeline: "4 weeks" }),
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
    });

    it("generates and persists roadmap", async () => {
      authMock.mockResolvedValueOnce({
        user: { id: "user-1" },
      } as any);

      prismaMock.roadmap.updateMany.mockResolvedValueOnce({ count: 0 });
      (prismaMock.roadmap.create as any).mockResolvedValueOnce({
        id: "road-created",
        title: "DP Master Plan (4 weeks)",
        goal: "Dynamic Programming",
        level: "intermediate",
        timeline: "4 weeks",
        items: [],
      });
      (prismaMock.roadmap.findFirst as any).mockResolvedValueOnce({
        id: "road-created",
        title: "DP Master Plan (4 weeks)",
        goal: "Dynamic Programming",
        level: "intermediate",
        timeline: "4 weeks",
        createdAt: new Date(),
        updatedAt: new Date(),
        items: [],
      });

      const req = new Request("http://localhost:3000/api/roadmap", {
        method: "POST",
        body: JSON.stringify({
          goal: "Dynamic Programming",
          level: "intermediate",
          timeline: "4 weeks",
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(201);
      const json = await res.json();
      expect(json.roadmap).toBeDefined();
    });

    it("rejects goals unrelated to DSA or too vague to plan", async () => {
      authMock.mockResolvedValueOnce({
        user: { id: "user-unrelated" },
      } as any);

      const req = new Request("http://localhost:3000/api/roadmap", {
        method: "POST",
        body: JSON.stringify({
          goal: "How to bake a chocolate cake with milk and sugar",
          level: "intermediate",
          timeline: "4 weeks",
        }),
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toContain("unrelated to Data Structures & Algorithms");
    });

    it("enforces rate limiting on repeated requests from the same user", async () => {
      const userId = "user-ratelimit-test";
      for (let i = 0; i < 3; i++) {
        authMock.mockResolvedValueOnce({
          user: { id: userId },
        } as any);
        prismaMock.roadmap.updateMany.mockResolvedValueOnce({ count: 0 });
        (prismaMock.roadmap.create as any).mockResolvedValueOnce({
          id: `road-${i}`,
          title: "Goal",
          goal: "Dynamic Programming",
          level: "intermediate",
          timeline: "4 weeks",
        });
        (prismaMock.roadmap.findFirst as any).mockResolvedValueOnce({
          id: `road-${i}`,
          title: "Goal",
          goal: "Dynamic Programming",
          level: "intermediate",
          timeline: "4 weeks",
          createdAt: new Date(),
          updatedAt: new Date(),
          items: [],
        });

        const req = new Request("http://localhost:3000/api/roadmap", {
          method: "POST",
          body: JSON.stringify({
            goal: "Dynamic Programming",
            level: "intermediate",
            timeline: "4 weeks",
          }),
        });
        const res = await POST(req);
        expect(res.status).toBe(201);
      }

      // 4th request within 1 minute should be rate limited
      authMock.mockResolvedValueOnce({
        user: { id: userId },
      } as any);
      const req = new Request("http://localhost:3000/api/roadmap", {
        method: "POST",
        body: JSON.stringify({
          goal: "Dynamic Programming",
          level: "intermediate",
          timeline: "4 weeks",
        }),
      });
      const res = await POST(req);
      expect(res.status).toBe(429);
      const json = await res.json();
      expect(json.error).toContain("Rate limit");
    });
  });
});
