import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const db = {
    groupMember: { findUnique: vi.fn() },
    problem: { findMany: vi.fn() },
    groupProblem: { createManyAndReturn: vi.fn() },
    $transaction: vi.fn(),
  };
  return { db, auth: vi.fn() };
});
vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({ prisma: mocks.db }));

import { POST } from "../[id]/problems/route";
import { MAX_GROUP_PROBLEMS_PER_BATCH } from "@/lib/groups/bulk-sharing";

function share(problemIds: string[]) {
  return POST(new Request("http://localhost/api/groups/group-1/problems", {
    method: "POST",
    body: JSON.stringify({ problemIds }),
  }), { params: Promise.resolve({ id: "group-1" }) });
}

function tracked(id: string, sharedProblemSourceId: string | null = null) {
  return {
    id,
    userId: "member-1",
    title: id,
    difficulty: "EASY",
    status: "UNSOLVED",
    titleSlug: null,
    leetcodeQuestionId: null,
    catalogProblemId: null,
    sharedProblemSourceId,
  };
}

describe("bulk sharing in Groups", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: "member-1" } });
    mocks.db.groupMember.findUnique.mockResolvedValue({ id: "membership" });
    mocks.db.$transaction.mockImplementation((work) => work(mocks.db));
  });

  it("reports new, duplicate, and unavailable selections without adding unowned problems", async () => {
    mocks.db.problem.findMany.mockResolvedValue([
      tracked("already-shared"),
      tracked("new"),
      tracked("copy-of-new", "new"),
    ]);
    mocks.db.groupProblem.createManyAndReturn.mockResolvedValue([{ identity: "custom:new" }]);

    const response = await share(["already-shared", "new", "copy-of-new", "new", "unowned"]);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      results: [
        { problemId: "already-shared", status: "alreadyShared" },
        { problemId: "new", status: "added" },
        { problemId: "copy-of-new", status: "alreadyShared" },
        { problemId: "unowned", status: "failed", reason: "This problem is unavailable in your tracker." },
      ],
    });
    expect(mocks.db.problem.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "member-1", id: { in: ["already-shared", "new", "copy-of-new", "unowned"] } },
    }));
    expect(mocks.db.groupProblem.createManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({
      data: [
        expect.objectContaining({ identity: "custom:already-shared", addedById: "member-1", groupId: "group-1" }),
        expect.objectContaining({ identity: "custom:new", addedById: "member-1", groupId: "group-1" }),
      ],
      skipDuplicates: true,
    }));
  });

  it("rechecks membership before writing the batch", async () => {
    mocks.db.groupMember.findUnique.mockResolvedValueOnce({ id: "membership" }).mockResolvedValueOnce(null);
    mocks.db.problem.findMany.mockResolvedValue([tracked("new")]);
    expect((await share(["new"])).status).toBe(403);
    expect(mocks.db.groupProblem.createManyAndReturn).not.toHaveBeenCalled();
  });

  it("rejects empty and oversized batches before loading any problems", async () => {
    expect((await share([])).status).toBe(400);
    const oversized = Array.from({ length: MAX_GROUP_PROBLEMS_PER_BATCH + 1 }, (_, index) => String(index));
    expect((await share(oversized)).status).toBe(400);
    expect(mocks.db.problem.findMany).not.toHaveBeenCalled();
  });
});
