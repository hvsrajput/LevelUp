// =============================================================================
// Catalog Service: Retrieval and Querying for Seeded Problems
// =============================================================================

import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  CURATED_CATALOG_PROBLEMS,
  getLeetCodeProblemUrl,
  type CatalogProblemItem,
} from "./catalog-data";
import { sanitizeCatalogTags, sanitizePatternTag } from "./dedup";

export interface CatalogQueryFilters {
  topic?: string;
  difficulty?: "EASY" | "MEDIUM" | "HARD" | "all";
  search?: string;
  limit?: number;
  offset?: number;
}

export interface CatalogQueryResult {
  problems: CatalogProblemItem[];
  total: number;
}

/**
 * Normalizes an in-memory problem item to have a deterministic ID
 */
function toNormalizedItem(p: CatalogProblemItem, index: number): CatalogProblemItem {
  return {
    ...p,
    id: p.id || `catalog-${index + 1}`,
    topicTags: sanitizeCatalogTags(p.topicTags || []),
    patternTag: sanitizePatternTag(p.patternTag) || "general",
    url: p.url ?? getLeetCodeProblemUrl(p.title),
  };
}

/**
 * Retrieve catalog problems with filtering, pagination, and offline fallback
 */
export async function getCatalogProblems(
  filters: CatalogQueryFilters = {}
): Promise<CatalogQueryResult> {
  const { topic, difficulty, search, limit = 50, offset = 0 } = filters;

  // Use in-memory catalog directly in test mode for performance and determinism
  if (process.env.NODE_ENV === "test" || process.env.VITEST) {
    return filterInMemoryCatalog(filters);
  }

  try {
    const where: Prisma.CatalogProblemWhereInput = {};

    if (difficulty && difficulty !== "all") {
      where.difficulty = difficulty;
    }

    if (search && search.trim()) {
      where.OR = [
        { title: { contains: search.trim(), mode: "insensitive" } },
        { summary: { contains: search.trim(), mode: "insensitive" } },
        { patternTag: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const [rawProblems, total] = await Promise.all([
      prisma.catalogProblem.findMany({
        where,
        skip: offset,
        take: limit,
        orderBy: { title: "asc" },
      }),
      prisma.catalogProblem.count({ where }),
    ]);

    if (rawProblems.length > 0) {
      let filtered = rawProblems.map((p) => {
        const inMemoryMatch = CURATED_CATALOG_PROBLEMS.find(
          (c) => c.title.toLowerCase() === p.title.toLowerCase()
        );
        return {
          id: p.id,
          title: p.title,
          difficulty: p.difficulty as "EASY" | "MEDIUM" | "HARD",
          topicTags: Array.isArray(p.topicTags)
            ? sanitizeCatalogTags(p.topicTags as string[])
            : [],
          patternTag: sanitizePatternTag(p.patternTag) || "general",
          summary: p.summary,
          url: inMemoryMatch?.url ?? getLeetCodeProblemUrl(p.title),
        };
      });

      // Filter by topic in topicTags if requested
      if (topic && topic !== "all") {
        filtered = filtered.filter((p) =>
          p.topicTags.some((t) => t.toLowerCase() === topic.toLowerCase())
        );
      }

      return {
        problems: filtered,
        total: topic && topic !== "all" ? filtered.length : total,
      };
    }
  } catch (err) {
    console.warn("Could not query CatalogProblem table, falling back to in-memory:", err);
  }

  // Fallback to in-memory curated catalog
  return filterInMemoryCatalog(filters);
}

/**
 * Filter the in-memory curated catalog
 */
function filterInMemoryCatalog(filters: CatalogQueryFilters): CatalogQueryResult {
  const { topic, difficulty, search, limit = 50, offset = 0 } = filters;
  let items = CURATED_CATALOG_PROBLEMS.map(toNormalizedItem);

  if (difficulty && difficulty !== "all") {
    items = items.filter((p) => p.difficulty === difficulty);
  }

  if (topic && topic !== "all") {
    items = items.filter((p) =>
      p.topicTags.some((t) => t.toLowerCase().includes(topic.toLowerCase()))
    );
  }

  if (search && search.trim()) {
    const term = search.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(term) ||
        p.summary.toLowerCase().includes(term) ||
        p.patternTag.toLowerCase().includes(term)
    );
  }

  const total = items.length;
  const paginated = items.slice(offset, offset + limit);

  return { problems: paginated, total };
}

/**
 * Retrieve a single catalog problem by ID or title
 */
export async function getCatalogProblemById(
  idOrTitle: string
): Promise<CatalogProblemItem | null> {
  if (process.env.NODE_ENV !== "test" && !process.env.VITEST) {
    try {
      const found = await prisma.catalogProblem.findFirst({
        where: {
          OR: [{ id: idOrTitle }, { title: idOrTitle }],
        },
      });

      if (found) {
        const inMemoryMatch = CURATED_CATALOG_PROBLEMS.find(
          (c) => c.title.toLowerCase() === found.title.toLowerCase()
        );
        return {
          id: found.id,
          title: found.title,
          difficulty: found.difficulty as "EASY" | "MEDIUM" | "HARD",
          topicTags: Array.isArray(found.topicTags)
            ? sanitizeCatalogTags(found.topicTags as string[])
            : [],
          patternTag: sanitizePatternTag(found.patternTag) || "general",
          summary: found.summary,
          url: inMemoryMatch?.url ?? getLeetCodeProblemUrl(found.title),
        };
      }
    } catch {
      // fallback
    }
  }

  // Fallback in-memory
  const normalized = CURATED_CATALOG_PROBLEMS.map(toNormalizedItem);
  return (
    normalized.find(
      (p) =>
        p.id === idOrTitle ||
        p.title.toLowerCase() === idOrTitle.toLowerCase()
    ) || null
  );
}

export interface UnsolvedCatalogItem extends CatalogProblemItem {
  trackedProblemId?: string | null;
  trackedShortCode?: string | null;
  isTracked?: boolean;
}

export interface UnsolvedCatalogResult {
  problems: UnsolvedCatalogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Shared server helper to retrieve unsolved catalog problems for a user.
 * Filters out any problem the user has marked as SOLVED in SQL via an anti-join (NOT EXISTS).
 * Tracked unsolved problems are marked with isTracked: true and trackedProblemId.
 */
export async function getUnsolvedCatalogForUser(
  userId: string,
  filters: CatalogQueryFilters = {},
  pageInput?: number | { page?: number; limit?: number },
  context?: {
    userProblems?: Array<{
      id?: string;
      shortCode?: string;
      catalogProblemId?: string | null;
      leetcodeQuestionId?: number | null;
      title?: string;
      status?: string;
    }>;
  }
): Promise<UnsolvedCatalogResult> {
  const page = typeof pageInput === "number" ? pageInput : pageInput?.page || 1;
  const pageSize =
    (typeof pageInput === "object" && pageInput.limit) || filters.limit || 50;
  const offset =
    filters.offset !== undefined ? filters.offset : (page - 1) * pageSize;

  // 1. Try SQL anti-join query if prisma.$queryRawUnsafe is available and not in test/mock fallback
  if (process.env.NODE_ENV !== "test" && !process.env.VITEST && prisma.$queryRawUnsafe) {
    try {
      const conditions: string[] = [
        `NOT EXISTS (
          SELECT 1 FROM "Problem" p_solved
          WHERE p_solved."userId" = $1
            AND p_solved.status = 'SOLVED'
            AND (
              p_solved."catalogProblemId" = cp.id
              OR (cp."leetcodeQuestionId" IS NOT NULL AND p_solved."leetcodeQuestionId" = cp."leetcodeQuestionId")
            )
        )`,
      ];
      const params: unknown[] = [userId];
      let paramIdx = 2;

      if (filters.difficulty && filters.difficulty !== "all") {
        conditions.push(`cp.difficulty = $${paramIdx}::"Difficulty"`);
        params.push(filters.difficulty);
        paramIdx++;
      }

      if (filters.search && filters.search.trim()) {
        conditions.push(
          `(cp.title ILIKE $${paramIdx} OR cp.summary ILIKE $${paramIdx} OR cp."patternTag" ILIKE $${paramIdx})`
        );
        params.push(`%${filters.search.trim()}%`);
        paramIdx++;
      }

      if (filters.topic && filters.topic !== "all") {
        conditions.push(
          `EXISTS (
            SELECT 1 FROM jsonb_array_elements_text(cp."topicTags") AS tag
            WHERE LOWER(tag) = LOWER($${paramIdx})
          )`
        );
        params.push(filters.topic.trim());
        paramIdx++;
      }

      const whereSql = conditions.join(" AND ");

      const countSql = `
        SELECT COUNT(*)::int AS total
        FROM "CatalogProblem" cp
        WHERE ${whereSql}
      `;

      const listSql = `
        SELECT 
          cp.id,
          cp.title,
          cp.slug,
          cp."leetcodeQuestionId",
          cp.difficulty,
          cp."topicTags",
          cp."patternTag",
          cp.summary,
          p_tracked.id AS "userProblemId",
          p_tracked."shortCode" AS "userProblemShortCode"
        FROM "CatalogProblem" cp
        LEFT JOIN LATERAL (
          SELECT p.id, p."shortCode"
          FROM "Problem" p
          WHERE p."userId" = $1
            AND p.status != 'SOLVED'
            AND (
              p."catalogProblemId" = cp.id
              OR (cp."leetcodeQuestionId" IS NOT NULL AND p."leetcodeQuestionId" = cp."leetcodeQuestionId")
            )
          LIMIT 1
        ) p_tracked ON TRUE
        WHERE ${whereSql}
        ORDER BY cp.title ASC
        LIMIT $${paramIdx} OFFSET $${paramIdx + 1}
      `;

      const [countRows, dataRows] = await Promise.all([
        prisma.$queryRawUnsafe<Array<{ total: number }>>(countSql, ...params),
        prisma.$queryRawUnsafe<
          Array<{
            id: string;
            title: string;
            slug?: string | null;
            leetcodeQuestionId?: number | null;
            difficulty: "EASY" | "MEDIUM" | "HARD";
            topicTags: string[];
            patternTag?: string | null;
            summary: string;
            userProblemId?: string | null;
            userProblemShortCode?: string | null;
          }>
        >(listSql, ...params, pageSize, offset),
      ]);

      const total = countRows[0]?.total ?? 0;
      const problems: UnsolvedCatalogItem[] = (dataRows || []).map((r) => {
        const inMemoryMatch = CURATED_CATALOG_PROBLEMS.find(
          (c) => c.title.toLowerCase() === r.title.toLowerCase()
        );
        const isTracked = !!r.userProblemId;
        return {
          id: r.id,
          title: r.title,
          slug: r.slug,
          leetcodeQuestionId: r.leetcodeQuestionId ?? undefined,
          difficulty: r.difficulty,
          topicTags: sanitizeCatalogTags(
            Array.isArray(r.topicTags) ? r.topicTags : []
          ),
          patternTag: sanitizePatternTag(r.patternTag) || "general",
          summary: r.summary,
          url: inMemoryMatch?.url ?? getLeetCodeProblemUrl(r.title),
          isTracked,
          trackedProblemId: r.userProblemShortCode || r.userProblemId || null,
          trackedShortCode: r.userProblemShortCode || null,
        };
      });

      return {
        problems,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize) || 1,
      };
    } catch (err) {
      console.warn("SQL anti-join failed, falling back to service resolver:", err);
    }
  }

  // 2. Fallback (offline / test / Prisma mock)
  let userProblems: Array<{
    id?: string;
    shortCode?: string;
    catalogProblemId?: string | null;
    leetcodeQuestionId?: number | null;
    title?: string;
    status?: string;
  }> = [];

  if (context?.userProblems && Array.isArray(context.userProblems)) {
    userProblems = context.userProblems;
  } else if (userId === "anonymous") {
    userProblems = [];
  } else if (prisma.problem?.findMany) {
    try {
      const res = await prisma.problem.findMany({
        where: { userId },
        select: {
          id: true,
          shortCode: true,
          catalogProblemId: true,
          leetcodeQuestionId: true,
          title: true,
          status: true,
        },
      });
      if (Array.isArray(res)) {
        userProblems = res;
      }
    } catch {
      userProblems = [];
    }
  }

  const solvedCatalogIds = new Set<string>();
  const solvedLeetcodeIds = new Set<number>();
  const solvedTitles = new Set<string>();
  const trackedMap = new Map<string, { id: string; shortCode: string }>();

  for (const p of userProblems) {
    if (p.status === "SOLVED") {
      if (p.catalogProblemId) solvedCatalogIds.add(p.catalogProblemId);
      if (p.leetcodeQuestionId != null) solvedLeetcodeIds.add(p.leetcodeQuestionId);
      if (p.title) solvedTitles.add(p.title.toLowerCase().trim());
    } else {
      const info = { id: p.id || "", shortCode: p.shortCode || p.id || "" };
      if (p.catalogProblemId) trackedMap.set(`cat:${p.catalogProblemId}`, info);
      if (p.leetcodeQuestionId != null) trackedMap.set(`lc:${p.leetcodeQuestionId}`, info);
      if (p.title) trackedMap.set(`title:${p.title.toLowerCase().trim()}`, info);
    }
  }

  // Query catalog rows from database if possible, or use CURATED_CATALOG_PROBLEMS
  let baseCatalog: CatalogProblemItem[] = [];
  if (prisma.catalogProblem?.findMany && process.env.NODE_ENV !== "test" && !process.env.VITEST) {
    try {
      const dbRows = await prisma.catalogProblem.findMany({
        orderBy: { title: "asc" },
      });
      if (dbRows.length > 0) {
        baseCatalog = dbRows.map((p) => {
          const inMemoryMatch = CURATED_CATALOG_PROBLEMS.find(
            (c) => c.title.toLowerCase() === p.title.toLowerCase()
          );
          return {
            id: p.id,
            title: p.title,
            slug: p.slug,
            leetcodeQuestionId: p.leetcodeQuestionId ?? undefined,
            difficulty: p.difficulty as "EASY" | "MEDIUM" | "HARD",
            topicTags: sanitizeCatalogTags(
              Array.isArray(p.topicTags) ? (p.topicTags as string[]) : []
            ),
            patternTag: sanitizePatternTag(p.patternTag) || "general",
            summary: p.summary,
            url: inMemoryMatch?.url ?? getLeetCodeProblemUrl(p.title),
          };
        });
      }
    } catch {
      // fallback to CURATED_CATALOG_PROBLEMS
    }
  }

  if (baseCatalog.length === 0) {
    baseCatalog = CURATED_CATALOG_PROBLEMS.map(toNormalizedItem);
  }

  let filtered = baseCatalog.filter((item) => {
    if (item.id && solvedCatalogIds.has(item.id)) return false;
    if (item.leetcodeQuestionId != null && solvedLeetcodeIds.has(item.leetcodeQuestionId)) return false;
    if (solvedTitles.has(item.title.toLowerCase().trim())) return false;
    return true;
  });

  if (filters.difficulty && filters.difficulty !== "all") {
    filtered = filtered.filter((p) => p.difficulty === filters.difficulty);
  }

  if (filters.topic && filters.topic !== "all") {
    const tLower = filters.topic.toLowerCase().trim();
    filtered = filtered.filter((p) =>
      p.topicTags.some((t) => t.toLowerCase().trim() === tLower)
    );
  }

  if (filters.search && filters.search.trim()) {
    const s = filters.search.toLowerCase().trim();
    filtered = filtered.filter(
      (p) =>
        p.title.toLowerCase().includes(s) ||
        p.summary.toLowerCase().includes(s) ||
        (p.patternTag && p.patternTag.toLowerCase().includes(s))
    );
  }

  const total = filtered.length;
  const paged = filtered.slice(offset, offset + pageSize);

  const problems: UnsolvedCatalogItem[] = paged.map((item) => {
    const tracked =
      (item.id && trackedMap.get(`cat:${item.id}`)) ||
      (item.leetcodeQuestionId != null && trackedMap.get(`lc:${item.leetcodeQuestionId}`)) ||
      trackedMap.get(`title:${item.title.toLowerCase().trim()}`);

    return {
      ...item,
      isTracked: !!tracked,
      trackedProblemId: tracked?.shortCode || tracked?.id || null,
      trackedShortCode: tracked?.shortCode || null,
    };
  });

  return {
    problems,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize) || 1,
  };
}
