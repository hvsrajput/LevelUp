import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { CURATED_CATALOG_PROBLEMS, getLeetCodeProblemUrl } from "@/lib/catalog/catalog-data";
import { normalizeTitle } from "@/lib/custom-roadmap/parser";
import type { QuestionEntry } from "@/lib/custom-roadmap/types";
import { prisma } from "@/lib/prisma";

const trackedProblemSelect = {
  id: true,
  shortCode: true,
  title: true,
  difficulty: true,
  status: true,
  solvedDay: true,
  leetcodeQuestionId: true,
  titleSlug: true,
  catalogProblemId: true,
} satisfies Prisma.ProblemSelect;

export function loadRoadmapProblems(userId: string) {
  return prisma.problem.findMany({ where: { userId }, select: trackedProblemSelect });
}

type TrackedProblem = Awaited<ReturnType<typeof loadRoadmapProblems>>[number];
type ProblemReference = Pick<QuestionEntry, "title" | "leetcodeId" | "slug" | "difficultyTag">;

const curatedCatalog = new Map(CURATED_CATALOG_PROBLEMS.map((problem) => [
  normalizeTitle(problem.title),
  {
    id: null,
    title: problem.title,
    slug: (problem.url || getLeetCodeProblemUrl(problem.title)).split("/")[4],
    leetcodeQuestionId: problem.leetcodeQuestionId ?? null,
    difficulty: problem.difficulty,
    summary: problem.summary,
  },
]));

function findTrackedProblem(problems: TrackedProblem[], reference: ProblemReference) {
  return problems.find((p) => p.id === reference.title) ??
    problems.find((p) => reference.leetcodeId && p.leetcodeQuestionId === reference.leetcodeId) ??
    problems.find((p) => reference.slug && p.titleSlug === reference.slug) ??
    problems.find((p) => normalizeTitle(p.title) === normalizeTitle(reference.title) &&
      (!reference.leetcodeId || !p.leetcodeQuestionId || p.leetcodeQuestionId === reference.leetcodeId));
}

/**
 * Resolves each reference to a personal problem, including title and catalog ID
 * references stored by older roadmaps.
 */
export async function ensureRoadmapProblems(
  userId: string,
  references: ProblemReference[],
  tracked?: TrackedProblem[]
): Promise<Array<TrackedProblem | undefined>> {
  if (references.length === 0) return [];
  const problems = tracked ?? await loadRoadmapProblems(userId) ?? [];
  const resolved = references.map((reference) => findTrackedProblem(problems, reference));
  const missing = references.filter((reference, index) => !resolved[index] && reference.title.trim());
  if (missing.length === 0) return resolved;

  const titles = [...new Set(missing.map((reference) => reference.title.trim()))];
  const numbers = [...new Set(missing.flatMap((reference) => reference.leetcodeId ? [reference.leetcodeId] : []))];
  const slugs = [...new Set(missing.flatMap((reference) => reference.slug ? [reference.slug] : []))];
  const catalog = await prisma.catalogProblem.findMany({
    where: {
      OR: [
        { id: { in: titles } },
        { title: { in: titles, mode: "insensitive" } },
        { leetcodeQuestionId: { in: numbers } },
        { slug: { in: slugs } },
      ],
    },
    select: { id: true, title: true, slug: true, leetcodeQuestionId: true, difficulty: true, summary: true },
  }) ?? [];
  const pending = new Map<string, Prisma.ProblemCreateManyInput>();
  const lookup = references.map((reference, index) => {
    if (resolved[index] || !reference.title.trim()) return undefined;

    const titleKey = normalizeTitle(reference.title);
    const curated = curatedCatalog.get(titleKey);
    const match = catalog.find((p) => p.id === reference.title) ??
      catalog.find((p) => reference.leetcodeId && p.leetcodeQuestionId === reference.leetcodeId) ??
      catalog.find((p) => reference.slug && p.slug === reference.slug) ??
      catalog.find((p) => normalizeTitle(p.title) === titleKey &&
        (!reference.leetcodeId || p.leetcodeQuestionId === reference.leetcodeId)) ??
      (reference.leetcodeId && curated?.leetcodeQuestionId !== reference.leetcodeId ? undefined : curated);
    if (!match && /^c[a-z0-9]{24}$/.test(reference.title)) return undefined;

    const questionId = match?.leetcodeQuestionId ?? reference.leetcodeId;
    const slug = match?.slug ?? reference.slug;
    const title = match?.title ?? reference.title.trim();
    const existing = problems.find((p) => match?.id && p.catalogProblemId === match.id) ??
      findTrackedProblem(problems, { title, leetcodeId: questionId, slug });
    if (existing) {
      resolved[index] = existing;
      return undefined;
    }

    const identity = questionId ? `leetcode:${questionId}` : slug ? `slug:${slug}` : `title:${titleKey || title}`;
    const shortCode = `rm-${createHash("sha256").update(JSON.stringify([userId, identity])).digest("hex").slice(0, 24)}`;
    const difficulty = reference.difficultyTag === "Easy" ? "EASY" :
      reference.difficultyTag === "Hard" ? "HARD" : "MEDIUM";
    if (!pending.has(shortCode)) {
      pending.set(shortCode, {
        userId,
        shortCode,
        title,
        description: match?.summary || title,
        difficulty: match?.difficulty ?? difficulty,
        source: match || questionId || slug ? "LEETCODE" : "MANUAL",
        status: "ATTEMPTED",
        leetcodeQuestionId: questionId,
        titleSlug: slug,
        catalogProblemId: match?.id,
      });
    }
    return { shortCode, questionId };
  });

  if (pending.size === 0) return resolved;

  await prisma.problem.createMany({ data: [...pending.values()], skipDuplicates: true });
  const added = await prisma.problem.findMany({
    where: {
      userId,
      OR: [
        { shortCode: { in: [...pending.keys()] } },
        { leetcodeQuestionId: { in: [...pending.values()].flatMap((p) =>
          p.leetcodeQuestionId ? [p.leetcodeQuestionId] : []
        ) } },
      ],
    },
    select: trackedProblemSelect,
  });
  return resolved.map((problem, index) => {
    const key = lookup[index];
    return problem ?? (key && added.find((p) =>
      p.shortCode === key.shortCode || Boolean(key.questionId && p.leetcodeQuestionId === key.questionId)
    ));
  });
}
