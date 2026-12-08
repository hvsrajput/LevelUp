/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: vi.fn(),
    roadmap: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    roadmapItem: {
      createMany: vi.fn(),
    },
    problem: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      createMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    catalogProblem: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { POST } from "../route";

const authMock = vi.mocked(auth);
const prismaMock = vi.mocked(prisma, { deep: true });

describe("POST /api/roadmap/confirm (Change 3 Phase 2)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (prismaMock.$transaction as any).mockImplementation((work: any) => work(prisma));
    prismaMock.problem.findMany.mockResolvedValue([]);
    prismaMock.problem.createMany.mockResolvedValue({ count: 1 });
    prismaMock.catalogProblem.findMany.mockResolvedValue([]);
  });

  it("returns 401 when unauthenticated", async () => {
    authMock.mockResolvedValueOnce(null as any);
    const req = new Request("http://localhost:3000/api/roadmap/confirm", {
      method: "POST",
      body: JSON.stringify({ draftId: "draft-1", selectedNumbers: [56] }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("rejects when draft is expired", async () => {
    authMock.mockResolvedValueOnce({
      user: { id: "user-expired" },
    } as any);

    (prismaMock.roadmap.findUnique as any).mockResolvedValueOnce({
      id: "draft-expired",
      userId: "user-expired",
      isActive: false,
      customDraft: {
        type: "ROADMAP_PROPOSAL_DRAFT",
        expiresAt: Date.now() - 10000, // expired 10 seconds ago
        weeklyPlan: { weeks: [] },
        proposal: { problems: [{ questionNumber: 56 }] },
      },
    });

    const req = new Request("http://localhost:3000/api/roadmap/confirm", {
      method: "POST",
      body: JSON.stringify({ draftId: "draft-expired", selectedNumbers: [56] }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("expired");
  });

  it("rejects tampered problem numbers not in the draft proposal", async () => {
    authMock.mockResolvedValueOnce({
      user: { id: "user-tamper" },
    } as any);

    (prismaMock.roadmap.findUnique as any).mockResolvedValueOnce({
      id: "draft-1",
      userId: "user-tamper",
      isActive: false,
      customDraft: {
        type: "ROADMAP_PROPOSAL_DRAFT",
        expiresAt: Date.now() + 3600000,
        weeklyPlan: { weeks: [] },
        proposal: {
          problems: [
            { questionNumber: 56, title: "Merge Intervals", difficulty: "MEDIUM", topic: "Intervals" },
          ],
        },
      },
    });

    // Client maliciously sends #99999 which was NOT proposed
    const req = new Request("http://localhost:3000/api/roadmap/confirm", {
      method: "POST",
      body: JSON.stringify({ draftId: "draft-1", selectedNumbers: [99999] }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("not in the draft proposal");
  });

  it("caps selected numbers at 60 problems", async () => {
    authMock.mockResolvedValueOnce({
      user: { id: "user-cap" },
    } as any);

    const excessiveNumbers = Array.from({ length: 61 }, (_, i) => i + 1);
    const req = new Request("http://localhost:3000/api/roadmap/confirm", {
      method: "POST",
      body: JSON.stringify({ draftId: "draft-1", selectedNumbers: excessiveNumbers }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("maximum of 60 problems");
  });

  it("successfully imports selected problems and completes roadmap without LLM call", async () => {
    authMock.mockResolvedValueOnce({
      user: { id: "user-confirm-success" },
    } as any);

    (prismaMock.roadmap.findUnique as any).mockResolvedValueOnce({
      id: "draft-valid",
      userId: "user-confirm-success",
      title: "Intervals Plan",
      goal: "Intervals",
      level: "intermediate",
      timeline: "4 weeks",
      isActive: false,
      customDraft: {
        type: "ROADMAP_PROPOSAL_DRAFT",
        expiresAt: Date.now() + 3600000,
        weeklyPlan: {
          weeks: [
            {
              weekNumber: 1,
              title: "Week 1",
              focusTopics: ["Intervals"],
              rationale: "Interval drills",
            },
          ],
        },
        proposal: {
          problems: [
            { questionNumber: 56, title: "Merge Intervals", difficulty: "MEDIUM", topic: "Intervals" },
          ],
        },
      },
    });

    (prismaMock.problem.findMany as any).mockResolvedValueOnce([]); // user solved
    (prismaMock.roadmap.updateMany as any).mockResolvedValueOnce({});
    (prismaMock.roadmap.update as any).mockResolvedValueOnce({ id: "draft-valid" });
    (prismaMock.roadmapItem.createMany as any).mockResolvedValueOnce({});

    // getUserRoadmapWithProgress mock responses
    (prismaMock.user.findUnique as any).mockResolvedValueOnce({ timezone: "UTC" });
    (prismaMock.roadmap.findFirst as any).mockResolvedValueOnce({
      id: "draft-valid",
      title: "Intervals Plan",
      goal: "Intervals",
      level: "intermediate",
      timeline: "4 weeks",
      isActive: true,
      items: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    (prismaMock.problem.findMany as any).mockResolvedValueOnce([]);

    const req = new Request("http://localhost:3000/api/roadmap/confirm", {
      method: "POST",
      body: JSON.stringify({ draftId: "draft-valid", selectedNumbers: [56] }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.roadmap).toBeDefined();
    expect(json.importReport).toBeDefined();
    expect(json.importReport.imported).toContain(56);
    expect(prismaMock.problem.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ userId: "user-confirm-success", leetcodeQuestionId: 56 })],
    }));
  });
});
