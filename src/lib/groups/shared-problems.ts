import type { GroupProblem, Prisma, ProblemStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getTodayInTimezone, sanitizeTimezone } from "@/lib/date";
import { getLeetCodeClient } from "@/lib/leetcode/client";
import { getProblemLeetCodeUrl, safeLeetCodeUrl } from "@/lib/leetcode/url";
import { generateShortCode } from "@/lib/utils";
import type { GroupShareResult } from "./bulk-sharing";

export type ShareProblemInput = { problemId: string } | { url: string };

export type SharedProblemRow = {
  id: string;
  title: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  url: string | null;
  addedBy: string | null;
  solvers: Array<{ id: string; name: string }>;
  myProblemId: string | null;
  myStatus: ProblemStatus;
};

export const SHARED_PROBLEMS_PAGE_SIZE = 25;

export class SharedProblemError extends Error {
  constructor(message: string, readonly status: 400 | 403 | 404 | 502) {
    super(message);
  }
}

const personalSelect = {
  id: true,
  userId: true,
  title: true,
  difficulty: true,
  status: true,
  titleSlug: true,
  leetcodeQuestionId: true,
  catalogProblemId: true,
  sharedProblemSourceId: true,
} satisfies Prisma.ProblemSelect;

type PersonalProblem = Prisma.ProblemGetPayload<{ select: typeof personalSelect }>;
type ProblemIdentity = Pick<GroupProblem, "leetcodeQuestionId" | "titleSlug" | "catalogProblemId" | "sourceProblemId">;
type ShareableProblem = ProblemIdentity & Pick<GroupProblem, "identity" | "title" | "difficulty">;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function problemSlugFromUrl(value: string) {
  if (!safeLeetCodeUrl(value)) return null;
  const url = new URL(value);
  if (url.username || url.password || url.port) return null;
  const [, section, slug] = url.pathname.toLowerCase().split("/");
  return section === "problems" && slug && slugPattern.test(slug) ? slug : null;
}

async function resolveLeetCodeProblem(slug: string, catalogProblemId?: string | null): Promise<ShareableProblem> {
  const catalog = await prisma.catalogProblem.findFirst({
    where: {
      leetcodeQuestionId: { not: null },
      OR: [{ slug }, ...(catalogProblemId ? [{ id: catalogProblemId }] : [])],
    },
    select: { id: true, title: true, difficulty: true, slug: true, leetcodeQuestionId: true },
  });
  if (catalog?.leetcodeQuestionId) {
    return {
      identity: `leetcode:${catalog.leetcodeQuestionId}`,
      title: catalog.title,
      difficulty: catalog.difficulty,
      leetcodeQuestionId: catalog.leetcodeQuestionId,
      titleSlug: catalog.slug || slug,
      catalogProblemId: catalog.id,
      sourceProblemId: null,
    };
  }

  const problem = await getLeetCodeClient().getProblemBySlug(slug);
  if (!problem?.questionId || !slugPattern.test(problem.titleSlug)) {
    throw new SharedProblemError("Could not find that problem on LeetCode. Check the link and try again.", 502);
  }

  return {
    identity: `leetcode:${problem.questionId}`,
    title: problem.title,
    difficulty: problem.difficulty,
    leetcodeQuestionId: problem.questionId,
    titleSlug: problem.titleSlug,
    catalogProblemId: null,
    sourceProblemId: null,
  };
}

async function shareableProblem(userId: string, input: ShareProblemInput): Promise<ShareableProblem> {
  if ("url" in input) {
    const slug = problemSlugFromUrl(input.url);
    if (!slug) throw new SharedProblemError("Enter a LeetCode problem link.", 400);
    return resolveLeetCodeProblem(slug);
  }

  const problem = await prisma.problem.findFirst({
    where: { id: input.problemId, userId },
    select: personalSelect,
  });
  if (!problem) throw new SharedProblemError("Choose a problem from your tracker.", 404);
  return shareableTrackerProblem(problem);
}

async function shareableTrackerProblem(
  problem: PersonalProblem,
  catalogByNumber?: ReadonlyMap<number, { id: string; slug: string | null }>,
): Promise<ShareableProblem> {
  const slug = problem.titleSlug?.toLowerCase().trim();
  if (problem.leetcodeQuestionId) {
    const catalog = catalogByNumber
      ? catalogByNumber.get(problem.leetcodeQuestionId)
      : await prisma.catalogProblem.findUnique({
          where: { leetcodeQuestionId: problem.leetcodeQuestionId },
          select: { id: true, slug: true },
        });
    return {
      identity: `leetcode:${problem.leetcodeQuestionId}`,
      title: problem.title,
      difficulty: problem.difficulty,
      leetcodeQuestionId: problem.leetcodeQuestionId,
      titleSlug: catalog?.slug ?? (slug && slugPattern.test(slug) ? slug : null),
      catalogProblemId: catalog?.id ?? problem.catalogProblemId,
      sourceProblemId: null,
    };
  }
  if (slug && slugPattern.test(slug)) {
    return resolveLeetCodeProblem(slug, problem.catalogProblemId);
  }

  const sourceProblemId = problem.sharedProblemSourceId ?? problem.id;
  return {
    identity: `custom:${sourceProblemId}`,
    title: problem.title,
    difficulty: problem.difficulty,
    leetcodeQuestionId: null,
    titleSlug: null,
    catalogProblemId: null,
    sourceProblemId,
  };
}

function personalProblemConditions(problem: ProblemIdentity): Prisma.ProblemWhereInput[] {
  if (problem.sourceProblemId) {
    return [{ id: problem.sourceProblemId }, { sharedProblemSourceId: problem.sourceProblemId }];
  }
  const conditions: Prisma.ProblemWhereInput[] = [];
  if (problem.leetcodeQuestionId) conditions.push({ leetcodeQuestionId: problem.leetcodeQuestionId });
  if (problem.catalogProblemId) conditions.push({ leetcodeQuestionId: null, catalogProblemId: problem.catalogProblemId });
  if (problem.titleSlug) {
    conditions.push({ leetcodeQuestionId: null, titleSlug: { equals: problem.titleSlug, mode: "insensitive" } });
  }
  return conditions;
}

function matchesSharedProblem(problem: PersonalProblem, shared: ProblemIdentity) {
  if (shared.sourceProblemId) {
    return problem.id === shared.sourceProblemId || problem.sharedProblemSourceId === shared.sourceProblemId;
  }
  if (problem.leetcodeQuestionId) return problem.leetcodeQuestionId === shared.leetcodeQuestionId;
  return Boolean(
    (shared.catalogProblemId && problem.catalogProblemId === shared.catalogProblemId) ||
    (shared.titleSlug && problem.titleSlug?.toLowerCase() === shared.titleSlug.toLowerCase())
  );
}

async function requireMembership(
  db: Pick<Prisma.TransactionClient, "groupMember">,
  groupId: string,
  userId: string,
) {
  const membership = await db.groupMember.findUnique({
    where: { userId_groupId: { userId, groupId } },
    select: { id: true },
  });
  if (!membership) throw new SharedProblemError("You must be a member to access shared problems.", 403);
}

export async function listSharedProblems(groupId: string, userId: string, page: number) {
  const group = await prisma.group.findFirst({
    where: { id: groupId, members: { some: { userId } } },
    select: { members: { select: { userId: true, user: { select: { name: true } } } } },
  });
  if (!group) throw new SharedProblemError("You must be a member to access shared problems.", 403);

  const [shared, total] = await Promise.all([
    prisma.groupProblem.findMany({
      where: { groupId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * SHARED_PROBLEMS_PAGE_SIZE,
      take: SHARED_PROBLEMS_PAGE_SIZE,
    }),
    prisma.groupProblem.count({ where: { groupId } }),
  ]);
  const members = new Map(group.members.map(({ userId: id, user }) => [id, user.name || "Group Member"]));
  const personalProblems = shared.length
    ? await prisma.problem.findMany({
        where: {
          userId: { in: [...members.keys()] },
          AND: [
            { OR: [{ userId }, { status: "SOLVED" }] },
            { OR: shared.flatMap(personalProblemConditions) },
          ],
        },
        select: personalSelect,
      })
    : [];

  const problems: SharedProblemRow[] = shared.map((row) => {
    const solvers = new Map<string, { id: string; name: string }>();
    let mine: PersonalProblem | undefined;
    for (const problem of personalProblems) {
      if (!matchesSharedProblem(problem, row)) continue;

      if (problem.userId === userId && (!mine || (mine.status !== "SOLVED" && problem.status === "SOLVED"))) {
        mine = problem;
      }
      if (problem.status === "SOLVED") {
        solvers.set(problem.userId, { id: problem.userId, name: members.get(problem.userId)! });
      }
    }
    return {
      id: row.id,
      title: row.title,
      difficulty: row.difficulty,
      url: getProblemLeetCodeUrl(row),
      addedBy: row.addedById ? members.get(row.addedById) ?? null : null,
      solvers: [...solvers.values()].sort((a, b) => a.name.localeCompare(b.name)),
      myProblemId: mine?.id ?? null,
      myStatus: mine?.status ?? "UNSOLVED",
    };
  });

  return { problems, totalPages: Math.ceil(total / SHARED_PROBLEMS_PAGE_SIZE), memberCount: members.size };
}

export async function addSharedProblem(groupId: string, userId: string, input: ShareProblemInput) {
  await requireMembership(prisma, groupId, userId);
  const problem = await shareableProblem(userId, input);

  return prisma.$transaction(async (tx) => {
    await requireMembership(tx, groupId, userId);
    const { count } = await tx.groupProblem.createMany({
      data: [{ groupId, addedById: userId, ...problem }],
      skipDuplicates: true,
    });
    return { added: count > 0 };
  });
}

export async function addSharedProblems(groupId: string, userId: string, problemIds: string[]): Promise<GroupShareResult[]> {
  await requireMembership(prisma, groupId, userId);
  const ids = [...new Set(problemIds)];
  const personal = await prisma.problem.findMany({
    where: { userId, id: { in: ids } },
    select: personalSelect,
  });
  const personalById = new Map(personal.map((problem) => [problem.id, problem]));
  const numbers = personal.flatMap(({ leetcodeQuestionId }) => leetcodeQuestionId ? [leetcodeQuestionId] : []);
  const catalogs = numbers.length
    ? await prisma.catalogProblem.findMany({
        where: { leetcodeQuestionId: { in: numbers } },
        select: { id: true, slug: true, leetcodeQuestionId: true },
      })
    : [];
  const catalogByNumber = new Map(catalogs.flatMap((catalog) =>
    catalog.leetcodeQuestionId ? [[catalog.leetcodeQuestionId, catalog] as const] : []));

  const results: Array<{ problemId: string; problem: ShareableProblem } | Extract<GroupShareResult, { status: "failed" }>> = [];
  // Limit simultaneous upstream lookups when older LeetCode records only have a slug.
  for (let offset = 0; offset < ids.length; offset += 5) {
    const batch = await Promise.all(ids.slice(offset, offset + 5).map(async (problemId) => {
      const problem = personalById.get(problemId);
      if (!problem) return { problemId, status: "failed" as const, reason: "This problem is unavailable in your tracker." };
      try {
        return { problemId, problem: await shareableTrackerProblem(problem, catalogByNumber) };
      } catch (error) {
        if (!(error instanceof SharedProblemError)) console.error("Could not resolve a selected group problem", error);
        return {
          problemId,
          status: "failed" as const,
          reason: error instanceof SharedProblemError ? error.message : "Could not resolve this problem. Try again.",
        };
      }
    }));
    results.push(...batch);
  }

  const unique = new Map<string, ShareableProblem>();
  for (const entry of results) {
    if ("problem" in entry && !unique.has(entry.problem.identity)) unique.set(entry.problem.identity, entry.problem);
  }
  const added = await prisma.$transaction(async (tx) => {
    await requireMembership(tx, groupId, userId);
    if (unique.size === 0) return new Set<string>();
    const inserted = await tx.groupProblem.createManyAndReturn({
      data: [...unique.values()].map((problem) => ({ groupId, addedById: userId, ...problem })),
      skipDuplicates: true,
      select: { identity: true },
    });
    return new Set(inserted.map(({ identity }) => identity));
  });

  return results.map((entry) => "problem" in entry
    ? { problemId: entry.problemId, status: added.delete(entry.problem.identity) ? "added" : "alreadyShared" }
    : entry);
}

export function solveSharedProblem(groupId: string, groupProblemId: string, userId: string) {
  return prisma.$transaction(async (tx) => {
    await requireMembership(tx, groupId, userId);
    const shared = await tx.groupProblem.findFirst({ where: { id: groupProblemId, groupId } });
    if (!shared) throw new SharedProblemError("This problem is no longer in the group.", 404);

    const personalWhere: Prisma.ProblemWhereInput = { userId, OR: personalProblemConditions(shared) };
    const personal = await tx.problem.findMany({
      where: personalWhere,
      select: { id: true, status: true, leetcodeQuestionId: true },
    });
    if (personal.some((problem) => problem.status === "SOLVED")) return;

    const user = await tx.user.findUnique({ where: { id: userId }, select: { timezone: true } });
    const solvedAt = new Date();
    const solved = {
      status: "SOLVED" as const,
      solvedAt,
      solvedDay: getTodayInTimezone(sanitizeTimezone(user?.timezone), solvedAt),
    };
    const existing = personal.find((problem) => problem.leetcodeQuestionId !== null) ?? personal[0];
    if (existing) {
      await tx.problem.updateMany({
        where: { id: existing.id, userId, status: { not: "SOLVED" } },
        data: solved,
      });
      return;
    }

    const inserted = await tx.problem.createMany({
      data: [{
        userId,
        shortCode: generateShortCode(),
        title: shared.title,
        description: shared.title,
        difficulty: shared.difficulty,
        source: shared.leetcodeQuestionId ? "LEETCODE" : "MANUAL",
        leetcodeQuestionId: shared.leetcodeQuestionId,
        titleSlug: shared.titleSlug,
        catalogProblemId: shared.catalogProblemId,
        sharedProblemSourceId: shared.sourceProblemId,
        ...solved,
      }],
      skipDuplicates: true,
    });
    if (inserted.count > 0) return;
    // A concurrent import can insert the personal problem before this write.
    const concurrent = await tx.problem.findFirst({ where: personalWhere, select: { id: true } });
    if (!concurrent) throw new Error("Shared problem did not resolve to a personal record");
    await tx.problem.updateMany({
      where: { id: concurrent.id, userId, status: { not: "SOLVED" } },
      data: solved,
    });
  });
}
