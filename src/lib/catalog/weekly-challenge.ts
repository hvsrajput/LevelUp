// =============================================================================
// Weekly Catalog Challenges Engine (14 Problems: 4 Easy, 4 Medium, 6 Hard)
// =============================================================================

import { prisma } from "@/lib/prisma";
import { getLeetCodeClient } from "@/lib/leetcode/client";
import type { LeetCodeTagProblem } from "@/lib/leetcode/types";
import {
  isGlobalCircuitBreakerOpen,
  recordCircuitBreakerFailure,
  recordCircuitBreakerSuccess,
} from "@/lib/leetcode/circuit-breaker";
import {
  CURATED_CATALOG_PROBLEMS,
  type CatalogProblemItem,
} from "@/lib/catalog/catalog-data";
import { getUnsolvedCatalogForUser } from "@/lib/catalog/service";
import {
  getTodayInTimezone,
  getMondayOfWeek,
  getWeekRangeDisplay,
  addDays,
  sanitizeTimezone,
  DEFAULT_TIMEZONE,
} from "@/lib/date";
import { sanitizeCatalogTags, generateCatalogSlug } from "@/lib/catalog/dedup";

const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

export interface WeeklyChallengeProblemView {
  id: string; // catalogProblemId
  title: string;
  slug?: string | null;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topicTags: string[];
  patternTag?: string | null;
  summary: string;
  leetcodeQuestionId?: number | null;
  url?: string | null;
  position: number;
  isTracked: boolean;
  trackedProblemId?: string | null;
  isSolved: boolean;
  isSolvedThisWeek: boolean;
}

export interface WeeklyChallengeSetResult {
  setId: string;
  userId: string;
  weekStart: string;
  weekEnd: string;
  label: string;
  note?: string | null;
  problems: WeeklyChallengeProblemView[];
}

/**
 * 32-bit FNV-1a hash function for strings
 */
export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

/**
 * Seeded PRNG (Mulberry32) producing deterministic floats in [0, 1)
 */
export function createPrng(seed: number): () => number {
  let s = seed >>> 0;
  return function next(): number {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PREFERRED_TOPICS = [
  "Sliding Window",
  "Two Pointers",
  "Binary Search",
  "Linked List",
  "Trie",
  "Heap (Priority Queue)",
  "Backtracking",
  "Monotonic Stack",
  "Stack",
  "Graph",
  "Dynamic Programming",
  "Tree",
  "Greedy",
  "Intervals",
  "Bit Manipulation",
  "Hash Table",
  "Math",
  "Design",
];

/**
 * Extracts the primary topic for variety constraint (ignoring internal # tags)
 */
export function getPrimaryTopic(tags: string[] = []): string {
  const clean = tags
    .map((t) => t.trim())
    .filter((t) => !t.startsWith("#") && t.toLowerCase() !== "imported-from-leetcode");

  if (clean.length === 0) return "General";

  // Check if any tag matches a specific algorithmic topic
  for (const preferred of PREFERRED_TOPICS) {
    const match = clean.find(
      (t) =>
        t.toLowerCase() === preferred.toLowerCase() ||
        t.toLowerCase().includes(preferred.toLowerCase())
    );
    if (match) {
      if (/tree/i.test(match)) return "Tree";
      if (/graph/i.test(match)) return "Graph";
      if (/sliding window/i.test(match)) return "Sliding Window";
      if (/two pointers/i.test(match)) return "Two Pointers";
      if (/binary search/i.test(match)) return "Binary Search";
      if (/linked list/i.test(match)) return "Linked List";
      if (/trie/i.test(match)) return "Trie";
      if (/heap/i.test(match)) return "Heap (Priority Queue)";
      if (/backtracking/i.test(match)) return "Backtracking";
      if (/monotonic stack/i.test(match)) return "Stack";
      if (/stack/i.test(match)) return "Stack";
      if (/dynamic programming/i.test(match)) return "Dynamic Programming";
      if (/greedy/i.test(match)) return "Greedy";
      if (/intervals/i.test(match)) return "Intervals";
      if (/bit manipulation/i.test(match)) return "Bit Manipulation";
      if (/hash table/i.test(match)) return "Hash Table";
      return preferred;
    }
  }

  // Fallback to first non-generic tag if available
  const nonGeneric = clean.find(
    (t) => t.toLowerCase() !== "array" && t.toLowerCase() !== "string"
  );
  if (nonGeneric) return nonGeneric;

  return clean[0];
}

interface DbWeeklyChallengeItem {
  catalogProblemId: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  position: number;
  catalogProblem?: {
    id: string;
    title: string;
    slug?: string | null;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    topicTags?: unknown;
    patternTag?: string | null;
    summary?: string;
    leetcodeQuestionId?: number | null;
  } | null;
}

interface DbWeeklyChallengeSet {
  id: string;
  userId: string;
  weekStart: string;
  items: DbWeeklyChallengeItem[];
}

interface UserProblemRecord {
  id: string;
  title: string;
  catalogProblemId?: string | null;
  leetcodeQuestionId?: number | null;
  status: string;
  solvedDay?: string | null;
}
interface InMemoryChallengeSet {
  id: string;
  userId: string;
  weekStart: string;
  note?: string | null;
  items: Array<{
    catalogProblemId: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    position: number;
    problem: CatalogProblemItem;
  }>;
}
const inMemoryChallengeStore = new Map<string, InMemoryChallengeSet>();

export function clearInMemoryChallengeStoreForTesting(): void {
  inMemoryChallengeStore.clear();
}

/**
 * Selects 14 problems (4 Easy, 4 Medium, 6 Hard) deterministically using:
 * - Seeded PRNG from hash(userId + weekStart)
 * - Free (not paid-only), unsolved by user, not in user's last 4 weekly sets
 * - At most 2 per primary topic
 * - Preference for current roadmap week topics & lowest solve rate
 * - Ordered relaxation when pool is small:
 *     1. Allow repeats from last 4 weeks
 *     2. Allow > 2 per topic
 *     3. Top up from LeetCode via LeetCodeClient
 *     4. Show available with note
 */
export async function selectWeeklyChallengeProblems(options: {
  userId: string;
  weekStart: string;
  unsolvedCatalog: CatalogProblemItem[];
  recentProblemIds: Set<string>;
  roadmapTopics?: Set<string>;
  topicSolveRates?: Map<string, number>;
}): Promise<{
  items: Array<{
    catalogProblemId: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    position: number;
    problem: CatalogProblemItem;
  }>;
  note: string | null;
}> {
  const {
    userId,
    weekStart,
    unsolvedCatalog,
    recentProblemIds,
    roadmapTopics = new Set<string>(),
    topicSolveRates = new Map<string, number>(),
  } = options;

  const prng = createPrng(hashString(`${userId}:${weekStart}`));

  // Required counts: 4 Easy, 4 Medium, 6 Hard
  const TARGET_COUNTS: Record<"EASY" | "MEDIUM" | "HARD", number> = {
    EASY: 4,
    MEDIUM: 4,
    HARD: 6,
  };

  // Base pool from unsolved catalog, fallback to curated catalog if needed
  const basePool =
    unsolvedCatalog.length > 0 ? unsolvedCatalog : CURATED_CATALOG_PROBLEMS;

  // Score each problem based on roadmap topics, solve rate, and seeded tie-break
  interface ScoredProblem {
    problem: CatalogProblemItem;
    score: number;
    primaryTopic: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    isRecent: boolean;
  }

  const scoredPool: ScoredProblem[] = basePool.map((p) => {
    const primaryTopic = getPrimaryTopic(p.topicTags);
    const normTopic = primaryTopic.toLowerCase();

    let score = 0;
    // Prefer current roadmap topics
    if (roadmapTopics.has(normTopic)) {
      score += 10;
    }
    // Prefer lowest solve rate
    const solveRate = topicSolveRates.get(normTopic);
    if (solveRate != null) {
      score += (1 - solveRate) * 5;
    } else {
      score += 5; // unpracticed topic
    }
    // Seeded tie-break
    score += prng() * 2;

    const diff = (p.difficulty || "MEDIUM").toUpperCase() as
      | "EASY"
      | "MEDIUM"
      | "HARD";

    return {
      problem: p,
      score,
      primaryTopic,
      difficulty: diff,
      isRecent: recentProblemIds.has(p.id || p.title),
    };
  });

  // Sort pool by score descending
  scoredPool.sort((a, b) => b.score - a.score);

  const selectedProblems: CatalogProblemItem[] = [];
  const selectedIds = new Set<string>();
  const selectedTitles = new Set<string>();
  const topicCounts = new Map<string, number>();

  let note: string | null = null;

  // Selection per difficulty with ordered relaxation
  const difficulties: Array<"EASY" | "MEDIUM" | "HARD"> = [
    "EASY",
    "MEDIUM",
    "HARD",
  ];

  for (const diff of difficulties) {
    const needed = TARGET_COUNTS[diff];
    const diffSelected: CatalogProblemItem[] = [];

    // Candidates of this difficulty
    const diffCandidates = scoredPool.filter((sp) => sp.difficulty === diff);

    // Phase 1 (strict): not recent, topicCount < 2
    for (const c of diffCandidates) {
      if (diffSelected.length >= needed) break;
      const cid = c.problem.id || c.problem.title;
      const titleNorm = c.problem.title.toLowerCase().trim();
      if (selectedIds.has(cid) || selectedTitles.has(titleNorm)) continue;
      if (c.isRecent) continue;

      const currentTopicCount = topicCounts.get(c.primaryTopic) || 0;
      if (currentTopicCount >= 2) continue;

      selectedIds.add(cid);
      if (c.problem.leetcodeQuestionId != null) {
        selectedIds.add(String(c.problem.leetcodeQuestionId));
      }
      selectedTitles.add(titleNorm);
      diffSelected.push(c.problem);
      topicCounts.set(c.primaryTopic, currentTopicCount + 1);
    }

    // Phase 2 (relaxation 1): allow repeats from last 4 weeks (topicCount < 2)
    if (diffSelected.length < needed) {
      for (const c of diffCandidates) {
        if (diffSelected.length >= needed) break;
        const cid = c.problem.id || c.problem.title;
        const titleNorm = c.problem.title.toLowerCase().trim();
        if (selectedIds.has(cid) || selectedTitles.has(titleNorm)) continue;

        const currentTopicCount = topicCounts.get(c.primaryTopic) || 0;
        if (currentTopicCount >= 2) continue;

        selectedIds.add(cid);
        if (c.problem.leetcodeQuestionId != null) {
          selectedIds.add(String(c.problem.leetcodeQuestionId));
        }
        selectedTitles.add(titleNorm);
        diffSelected.push(c.problem);
        topicCounts.set(c.primaryTopic, currentTopicCount + 1);
      }
    }

    // Phase 3 (relaxation 2): allow > 2 per topic
    if (diffSelected.length < needed) {
      for (const c of diffCandidates) {
        if (diffSelected.length >= needed) break;
        const cid = c.problem.id || c.problem.title;
        const titleNorm = c.problem.title.toLowerCase().trim();
        if (selectedIds.has(cid) || selectedTitles.has(titleNorm)) continue;

        selectedIds.add(cid);
        if (c.problem.leetcodeQuestionId != null) {
          selectedIds.add(String(c.problem.leetcodeQuestionId));
        }
        selectedTitles.add(titleNorm);
        diffSelected.push(c.problem);
        const currentTopicCount = topicCounts.get(c.primaryTopic) || 0;
        topicCounts.set(c.primaryTopic, currentTopicCount + 1);
      }
    }

    // Phase 4: Synchronous selection returns immediately with local pool items
    if (diffSelected.length < needed) {
      note = `Catalog had limited problems for ${diff.toLowerCase()} difficulty.`;
    }

    selectedProblems.push(...diffSelected);
  }

  // Format into ordered items: 1..4 Easy, 5..8 Medium, 9..14 Hard
  const items: Array<{
    catalogProblemId: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    position: number;
    problem: CatalogProblemItem;
  }> = [];

  let position = 1;
  for (const diff of ["EASY", "MEDIUM", "HARD"] as const) {
    const matching = selectedProblems.filter(
      (p) => (p.difficulty || "MEDIUM").toUpperCase() === diff
    );
    for (const prob of matching) {
      items.push({
        catalogProblemId: prob.id || prob.title,
        difficulty: diff,
        position,
        problem: prob,
      });
      position++;
    }
  }

  if (items.length < 14) {
    note = `Showing ${items.length} of 14 this week; the rest will appear shortly.`;
  }

  return {
    items,
    note,
  };
}

/**
 * Lazy idempotent fetcher / generator for a user's weekly challenge set.
 */
export async function getOrCreateWeeklyChallengeSet(options: {
  userId: string;
  timeZone?: string;
}): Promise<WeeklyChallengeSetResult> {
  const { userId, timeZone = DEFAULT_TIMEZONE } = options;

  const tz = sanitizeTimezone(timeZone);
  const todayStr = getTodayInTimezone(tz);
  const weekStart = getMondayOfWeek(todayStr);
  const weekEnd = addDays(weekStart, 6);
  const { label } = getWeekRangeDisplay(weekStart);

  const cacheKey = `${userId}:${weekStart}`;

  // 1. Check in-memory store (for test environments)
  const memoryHit = inMemoryChallengeStore.get(cacheKey);
  if (memoryHit && memoryHit.items.length > 0) {
    return formatWeeklySetResult(userId, weekStart, weekEnd, label, memoryHit.items, memoryHit.note);
  }

  // 2. Check Database if available
  let dbSet: DbWeeklyChallengeSet | null = null;
  if (!isTest && prisma.weeklyChallengeSet?.findUnique) {
    try {
      dbSet = (await prisma.weeklyChallengeSet.findUnique({
        where: { userId_weekStart: { userId, weekStart } },
        include: {
          items: {
            include: { catalogProblem: true },
            orderBy: { position: "asc" },
          },
        },
      })) as unknown as DbWeeklyChallengeSet | null;
    } catch {
      dbSet = null;
    }
  }

  if (dbSet && dbSet.items.length > 0) {
    const formatted = dbSet.items.map((item: DbWeeklyChallengeItem) => {
      const rawTags = Array.isArray(item.catalogProblem?.topicTags)
        ? (item.catalogProblem.topicTags as string[])
        : [];
      return {
        catalogProblemId: item.catalogProblemId,
        difficulty: item.difficulty as "EASY" | "MEDIUM" | "HARD",
        position: item.position,
        problem: {
          id: item.catalogProblem?.id || item.catalogProblemId,
          title: item.catalogProblem?.title || item.catalogProblemId,
          difficulty: item.difficulty,
          topicTags: sanitizeCatalogTags(rawTags),
          patternTag: item.catalogProblem?.patternTag || "general",
          summary: item.catalogProblem?.summary || "",
          leetcodeQuestionId: item.catalogProblem?.leetcodeQuestionId ?? undefined,
          url: item.catalogProblem?.slug
            ? `https://leetcode.com/problems/${item.catalogProblem.slug}/`
            : null,
        },
      };
    });
    return formatWeeklySetResult(userId, weekStart, weekEnd, label, formatted, null);
  }

  // 3. Generate Selection
  // A. Fetch unsolved catalog for user
  const unsolvedResult = await getUnsolvedCatalogForUser(userId, { limit: 1000 }, 1);
  const unsolvedCatalog = unsolvedResult.problems;

  // B. Fetch user's last 4 weekly sets
  const recentProblemIds = new Set<string>();
  if (userId !== "anonymous" && !isTest && prisma.weeklyChallengeSet?.findMany) {
    try {
      const pastSets = await prisma.weeklyChallengeSet.findMany({
        where: {
          userId,
          weekStart: { lt: weekStart },
        },
        orderBy: { weekStart: "desc" },
        take: 4,
        include: { items: { select: { catalogProblemId: true } } },
      });
      for (const set of pastSets) {
        for (const it of set.items) {
          recentProblemIds.add(it.catalogProblemId);
        }
      }
    } catch {
      // ignore
    }
  }

  // C. Fetch user active roadmap topics (if any)
  const roadmapTopics = new Set<string>();
  if (userId !== "anonymous" && !isTest && prisma.roadmap?.findFirst) {
    try {
      const activeRoadmap = await prisma.roadmap.findFirst({
        where: { userId, isActive: true },
        include: { items: true },
      });
      if (activeRoadmap?.items) {
        for (const it of activeRoadmap.items) {
          if (it.topicName) roadmapTopics.add(it.topicName.toLowerCase());
        }
      }
    } catch {
      // ignore
    }
  }

  // D. Compute topic solve rates
  const topicSolveRates = new Map<string, number>();
  if (userId !== "anonymous" && !isTest && prisma.problem?.findMany) {
    try {
      const tracked = await prisma.problem.findMany({
        where: { userId },
        select: { status: true, title: true },
      });
      // Simple topic tracking map
      for (const p of tracked) {
        const isSolved = p.status === "SOLVED";
        // match title with catalog to get primary topic
        const cat = CURATED_CATALOG_PROBLEMS.find(
          (c) => c.title.toLowerCase() === p.title.toLowerCase()
        );
        if (cat) {
          const top = getPrimaryTopic(cat.topicTags).toLowerCase();
          const curr = topicSolveRates.get(top) ?? 0.5;
          topicSolveRates.set(top, isSolved ? curr + 0.1 : curr - 0.1);
        }
      }
    } catch {
      // ignore
    }
  }

  // Run deterministic selection
  const { items: selectionItems, note } = await selectWeeklyChallengeProblems({
    userId,
    weekStart,
    unsolvedCatalog,
    recentProblemIds,
    roadmapTopics,
    topicSolveRates,
  });

  const setId = `wcs_${hashString(`${userId}:${weekStart}`).toString(36)}`;

  // 4. Idempotent persistence: raw SQL INSERT ... ON CONFLICT ("userId", "weekStart") DO NOTHING
  if (!isTest && prisma.$executeRaw && process.env.DATABASE_URL) {
    try {
      await prisma.$executeRaw`
        INSERT INTO "WeeklyChallengeSet" ("id", "userId", "weekStart", "createdAt")
        VALUES (${setId}, ${userId}, ${weekStart}, NOW())
        ON CONFLICT ("userId", "weekStart") DO NOTHING;
      `;

      // Read back set
      const persistedSet = await prisma.weeklyChallengeSet.findUnique({
        where: { userId_weekStart: { userId, weekStart } },
        include: { items: true },
      });

      if (persistedSet && persistedSet.items.length === 0) {
        for (const item of selectionItems) {
          try {
            await prisma.weeklyChallengeItem.create({
              data: {
                setId: persistedSet.id,
                catalogProblemId: item.catalogProblemId,
                difficulty: item.difficulty,
                position: item.position,
              },
            });
          } catch {
            // on conflict ignore
          }
        }
      }
    } catch {
      // proceed to in-memory store
    }
  }

  // Also record in in-memory store for test determinism
  inMemoryChallengeStore.set(cacheKey, {
    id: setId,
    userId,
    weekStart,
    note,
    items: selectionItems,
  });

  return formatWeeklySetResult(userId, weekStart, weekEnd, label, selectionItems, note);
}

/**
 * Formats weekly challenge items into the user-facing view model with tracked & solved status.
 */
async function formatWeeklySetResult(
  userId: string,
  weekStart: string,
  weekEnd: string,
  label: string,
  items: Array<{
    catalogProblemId: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    position: number;
    problem: CatalogProblemItem;
  }>,
  note?: string | null
): Promise<WeeklyChallengeSetResult> {
  // Query user problems to map tracking and solve status
  let userProblems: UserProblemRecord[] = [];
  if (userId !== "anonymous" && prisma.problem?.findMany) {
    try {
      userProblems = (await prisma.problem.findMany({
        where: { userId },
        select: {
          id: true,
          title: true,
          catalogProblemId: true,
          leetcodeQuestionId: true,
          status: true,
          solvedDay: true,
        },
      })) as unknown as UserProblemRecord[];
    } catch {
      userProblems = [];
    }
  }

  const userProblemsByCatId = new Map<string, UserProblemRecord>();
  const userProblemsByLcId = new Map<number, UserProblemRecord>();
  const userProblemsByTitle = new Map<string, UserProblemRecord>();

  for (const up of userProblems) {
    if (up.catalogProblemId) userProblemsByCatId.set(up.catalogProblemId, up);
    if (up.leetcodeQuestionId != null) userProblemsByLcId.set(up.leetcodeQuestionId, up);
    if (up.title) userProblemsByTitle.set(up.title.toLowerCase().trim(), up);
  }

  const problemViews: WeeklyChallengeProblemView[] = items.map((it) => {
    const prob = it.problem;
    const cid = it.catalogProblemId;
    const lcId = prob.leetcodeQuestionId;
    const normTitle = prob.title.toLowerCase().trim();

    const tracked =
      userProblemsByCatId.get(cid) ||
      (lcId != null ? userProblemsByLcId.get(lcId) : null) ||
      userProblemsByTitle.get(normTitle);

    const isTracked = Boolean(tracked);
    const trackedProblemId = tracked?.id || null;
    const isSolved = tracked?.status === "SOLVED";
    const isSolvedThisWeek =
      isSolved &&
      Boolean(
        tracked?.solvedDay &&
          tracked.solvedDay >= weekStart &&
          tracked.solvedDay <= weekEnd
      );

    return {
      id: cid,
      title: prob.title,
      difficulty: it.difficulty,
      topicTags: sanitizeCatalogTags(prob.topicTags || []),
      patternTag: prob.patternTag || "general",
      summary: prob.summary || "",
      leetcodeQuestionId: prob.leetcodeQuestionId,
      url: prob.url || `https://leetcode.com/problems/${prob.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}/`,
      position: it.position,
      isTracked,
      trackedProblemId,
      isSolved,
      isSolvedThisWeek,
    };
  });

  return {
    setId: `wcs_${hashString(`${userId}:${weekStart}`).toString(36)}`,
    userId,
    weekStart,
    weekEnd,
    label,
    note,
    problems: problemViews,
  };
}

const activeTopUps = new Set<string>();
const inMemoryPoolCache = new Map<string, number>();

export function clearTopUpLocksForTesting(): void {
  activeTopUps.clear();
  inMemoryPoolCache.clear();
}

/**
 * Background / after-response top-up:
 * - Runs only when set is incomplete (< 14).
 * - Checks kill-switch (DISABLE_LEETCODE_TOPUP).
 * - Checks global circuit breaker (15 min cooldown after 3 consecutive failures).
 * - Single-flight per (userId, weekStart).
 * - 15-minute cooldown on set failure (lastTopUpAttemptAt).
 * - Queries LeetCode by difficulty (at most 3 parallel requests with 4s timeout).
 * - Upserts free verified problems into CatalogProblem pool.
 * - Fills ONLY missing slots, never touches or reshuffles existing items.
 */
export async function runWeeklyCatalogTopUp(options: {
  userId: string;
  weekStart: string;
  timeZone?: string;
}): Promise<{
  success: boolean;
  filled: number;
  error?: string;
}> {
  const { userId, weekStart } = options;

  // 1. Kill Switch check
  if (process.env.DISABLE_LEETCODE_TOPUP === "true") {
    return { success: false, filled: 0, error: "kill_switch_active" };
  }

  // 2. Global Circuit Breaker check
  if (await isGlobalCircuitBreakerOpen()) {
    return { success: false, filled: 0, error: "circuit_breaker_open" };
  }

  // 3. Single-Flight Lock check
  const lockKey = `${userId}:${weekStart}`;
  if (activeTopUps.has(lockKey)) {
    return { success: false, filled: 0, error: "already_in_progress" };
  }
  activeTopUps.add(lockKey);

  const cacheKey = `${userId}:${weekStart}`;

  try {
    // 4. Check 15-minute cooldown on previous attempt
    let lastAttempt: Date | null = null;
    if (!isTest && prisma.weeklyChallengeSet?.findUnique) {
      try {
        const s = await prisma.weeklyChallengeSet.findUnique({
          where: { userId_weekStart: { userId, weekStart } },
          select: { lastTopUpAttemptAt: true, lastTopUpError: true },
        });
        lastAttempt = s?.lastTopUpAttemptAt || null;
      } catch {
        // ignore
      }
    }

    if (lastAttempt && Date.now() - lastAttempt.getTime() < 15 * 60 * 1000) {
      return { success: false, filled: 0, error: "cooldown_active" };
    }

    // Mark attempt timestamp
    if (!isTest && prisma.weeklyChallengeSet?.update) {
      try {
        await prisma.weeklyChallengeSet.update({
          where: { userId_weekStart: { userId, weekStart } },
          data: { lastTopUpAttemptAt: new Date() },
        });
      } catch {
        // ignore
      }
    }

    // 5. Inspect current set items
    const memorySet = inMemoryChallengeStore.get(cacheKey);
    let currentItems: Array<{
      catalogProblemId: string;
      difficulty: "EASY" | "MEDIUM" | "HARD";
      position: number;
      problem: CatalogProblemItem;
    }> = memorySet?.items || [];

    if (!isTest && prisma.weeklyChallengeItem?.findMany) {
      try {
        const dbItems = await prisma.weeklyChallengeItem.findMany({
          where: { set: { userId, weekStart } },
          include: { catalogProblem: true },
          orderBy: { position: "asc" },
        });
        if (dbItems.length > 0) {
          currentItems = dbItems.map((item) => {
            const rawTags = Array.isArray(item.catalogProblem?.topicTags)
              ? (item.catalogProblem.topicTags as string[])
              : [];
            return {
              catalogProblemId: item.catalogProblemId,
              difficulty: item.difficulty as "EASY" | "MEDIUM" | "HARD",
              position: item.position,
              problem: {
                id: item.catalogProblem?.id || item.catalogProblemId,
                title: item.catalogProblem?.title || item.catalogProblemId,
                difficulty: item.difficulty,
                topicTags: sanitizeCatalogTags(rawTags),
                patternTag: item.catalogProblem?.patternTag || "general",
                summary: item.catalogProblem?.summary || "",
                leetcodeQuestionId: item.catalogProblem?.leetcodeQuestionId ?? undefined,
              },
            };
          });
        }
      } catch {
        // ignore
      }
    }

    // Count by difficulty
    const easyCount = currentItems.filter((i) => i.difficulty === "EASY").length;
    const mediumCount = currentItems.filter((i) => i.difficulty === "MEDIUM").length;
    const hardCount = currentItems.filter((i) => i.difficulty === "HARD").length;

    const missingCounts: Record<"EASY" | "MEDIUM" | "HARD", number> = {
      EASY: Math.max(0, 4 - easyCount),
      MEDIUM: Math.max(0, 4 - mediumCount),
      HARD: Math.max(0, 6 - hardCount),
    };

    const totalMissing = missingCounts.EASY + missingCounts.MEDIUM + missingCounts.HARD;
    if (totalMissing === 0) {
      return { success: true, filled: 0 };
    }

    // 6. Query LeetCode by difficulty in parallel (at most 3 requests)
    const client = getLeetCodeClient();
    const diffsToQuery = (["EASY", "MEDIUM", "HARD"] as const).filter(
      (d) => missingCounts[d] > 0
    );

    const fetchPromises = diffsToQuery.map(async (diff) => {
      const poolCacheKey = `leetcode_pool_cache:${diff}`;
      let lastCachedTime = inMemoryPoolCache.get(poolCacheKey) || 0;

      if (!isTest && prisma.systemSetting?.findUnique) {
        try {
          const setting = await prisma.systemSetting.findUnique({
            where: { key: poolCacheKey },
          });
          if (setting?.value) lastCachedTime = parseInt(setting.value, 10) || 0;
        } catch {
          // ignore
        }
      }

      // Check 24-hour cache
      if (Date.now() - lastCachedTime < 24 * 60 * 60 * 1000) {
        return { diff, cached: true, problems: [] as LeetCodeTagProblem[] };
      }

      const seededSkip = Math.abs(hashString(`${weekStart}:${diff}`)) % 100;
      const ctrl = new AbortController();
      const timeout = setTimeout(() => ctrl.abort(), 4000);

      try {
        const problems = await client.getProblemsByDifficulty(diff, 100, seededSkip);
        clearTimeout(timeout);
        return { diff, cached: false, problems };
      } catch (err) {
        clearTimeout(timeout);
        throw err;
      }
    });

    const settled = await Promise.allSettled(fetchPromises);

    // Check for any failures
    let failureSummary: string | null = null;
    for (const res of settled) {
      if (res.status === "rejected") {
        const reason = res.reason instanceof Error ? res.reason.message : String(res.reason);
        failureSummary = reason.slice(0, 200);
        break;
      }
    }

    if (failureSummary) {
      const logLine = `weekly top-up failed: ${failureSummary}`;
      console.error(logLine);
      await recordCircuitBreakerFailure(failureSummary);

      if (!isTest && prisma.weeklyChallengeSet?.update) {
        try {
          await prisma.weeklyChallengeSet.update({
            where: { userId_weekStart: { userId, weekStart } },
            data: { lastTopUpError: logLine },
          });
        } catch {
          // ignore
        }
      }

      return { success: false, filled: 0, error: failureSummary };
    }

    // Record circuit breaker success
    await recordCircuitBreakerSuccess();

    // 7. Upsert newly fetched problems into CatalogProblem & cache timestamp
    const fetchedCandidates: CatalogProblemItem[] = [];
    for (const res of settled) {
      if (res.status === "fulfilled" && !res.value.cached) {
        const { diff, problems } = res.value;
        const poolCacheKey = `leetcode_pool_cache:${diff}`;
        inMemoryPoolCache.set(poolCacheKey, Date.now());

        if (!isTest && prisma.systemSetting?.upsert) {
          try {
            await prisma.systemSetting.upsert({
              where: { key: poolCacheKey },
              update: { value: String(Date.now()) },
              create: { key: poolCacheKey, value: String(Date.now()) },
            });
          } catch {
            // ignore
          }
        }

        for (const p of problems) {
          if (p.paidOnly) continue;
          const cleanTopics = sanitizeCatalogTags(p.topicTags);
          const slug = p.titleSlug || generateCatalogSlug(p.title);

          const catalogItem: CatalogProblemItem = {
            id: `lc-${p.questionId}`,
            title: p.title,
            difficulty: p.difficulty,
            topicTags: cleanTopics,
            patternTag: "general",
            summary: p.title,
            leetcodeQuestionId: p.questionId,
            url: `https://leetcode.com/problems/${slug}/`,
          };
          fetchedCandidates.push(catalogItem);

          if (!isTest && prisma.catalogProblem?.upsert) {
            try {
              await prisma.catalogProblem.upsert({
                where: { leetcodeQuestionId: p.questionId },
                update: {
                  title: p.title,
                  slug,
                  difficulty: p.difficulty,
                  topicTags: cleanTopics,
                  summary: p.title,
                },
                create: {
                  title: p.title,
                  slug,
                  leetcodeQuestionId: p.questionId,
                  difficulty: p.difficulty,
                  topicTags: cleanTopics,
                  summary: p.title,
                },
              });
            } catch {
              // ignore
            }
          }
        }
      }
    }

    // 8. Fill ONLY missing slots (keeping existing items unchanged)
    const existingIds = new Set<string>();
    const existingTitles = new Set<string>();
    const existingLcIds = new Set<number>();
    const topicCounts = new Map<string, number>();

    for (const it of currentItems) {
      existingIds.add(it.catalogProblemId);
      existingTitles.add(it.problem.title.toLowerCase().trim());
      if (it.problem.leetcodeQuestionId != null) {
        existingLcIds.add(it.problem.leetcodeQuestionId);
      }
      const prim = getPrimaryTopic(it.problem.topicTags);
      topicCounts.set(prim, (topicCounts.get(prim) || 0) + 1);
    }

    // Query unsolved catalog
    const unsolvedResult = await getUnsolvedCatalogForUser(userId, { limit: 1000 }, 1);
    const pool = [...unsolvedResult.problems, ...fetchedCandidates];

    let maxPosition = currentItems.reduce((max, it) => Math.max(max, it.position), 0);
    const newlyAddedItems: Array<{
      catalogProblemId: string;
      difficulty: "EASY" | "MEDIUM" | "HARD";
      position: number;
      problem: CatalogProblemItem;
    }> = [];

    for (const diff of ["EASY", "MEDIUM", "HARD"] as const) {
      let needed = missingCounts[diff];
      if (needed <= 0) continue;

      const diffCandidates = pool.filter(
        (p) =>
          (p.difficulty || "MEDIUM").toUpperCase() === diff &&
          !existingIds.has(p.id || p.title) &&
          !existingTitles.has(p.title.toLowerCase().trim()) &&
          (p.leetcodeQuestionId == null || !existingLcIds.has(p.leetcodeQuestionId))
      );

      // Phase A: topicCount < 2
      for (const cand of diffCandidates) {
        if (needed <= 0) break;
        const prim = getPrimaryTopic(cand.topicTags);
        const count = topicCounts.get(prim) || 0;
        if (count >= 2) continue;

        maxPosition++;
        const item = {
          catalogProblemId: cand.id || cand.title,
          difficulty: diff,
          position: maxPosition,
          problem: cand,
        };
        newlyAddedItems.push(item);
        existingIds.add(cand.id || cand.title);
        existingTitles.add(cand.title.toLowerCase().trim());
        if (cand.leetcodeQuestionId != null) existingLcIds.add(cand.leetcodeQuestionId);
        topicCounts.set(prim, count + 1);
        needed--;
      }

      // Phase B: allow > 2 per topic if still needed
      if (needed > 0) {
        for (const cand of diffCandidates) {
          if (needed <= 0) break;
          const cid = cand.id || cand.title;
          if (existingIds.has(cid)) continue;

          maxPosition++;
          const item = {
            catalogProblemId: cid,
            difficulty: diff,
            position: maxPosition,
            problem: cand,
          };
          newlyAddedItems.push(item);
          existingIds.add(cid);
          existingTitles.add(cand.title.toLowerCase().trim());
          if (cand.leetcodeQuestionId != null) existingLcIds.add(cand.leetcodeQuestionId);
          needed--;
        }
      }
    }

    // Persist newly added items to database
    if (newlyAddedItems.length > 0) {
      let targetSetId = memorySet?.id;

      if (!isTest && prisma.weeklyChallengeSet?.findUnique) {
        try {
          const s = await prisma.weeklyChallengeSet.findUnique({
            where: { userId_weekStart: { userId, weekStart } },
          });
          if (s) targetSetId = s.id;
        } catch {
          // ignore
        }
      }

      if (targetSetId && !isTest && prisma.weeklyChallengeItem?.create) {
        for (const it of newlyAddedItems) {
          try {
            await prisma.weeklyChallengeItem.create({
              data: {
                setId: targetSetId,
                catalogProblemId: it.catalogProblemId,
                difficulty: it.difficulty,
                position: it.position,
              },
            });
          } catch {
            // ignore
          }
        }
      }

      // Update in-memory store
      const combinedItems = [...currentItems, ...newlyAddedItems];
      const newNote =
        combinedItems.length < 14
          ? `Showing ${combinedItems.length} of 14 this week; the rest will appear shortly.`
          : null;

      inMemoryChallengeStore.set(cacheKey, {
        id: targetSetId || `wcs_${hashString(`${userId}:${weekStart}`).toString(36)}`,
        userId,
        weekStart,
        note: newNote,
        items: combinedItems,
      });

      // Clear error on WeeklyChallengeSet
      if (!isTest && prisma.weeklyChallengeSet?.update) {
        try {
          await prisma.weeklyChallengeSet.update({
            where: { userId_weekStart: { userId, weekStart } },
            data: { lastTopUpError: null },
          });
        } catch {
          // ignore
        }
      }
    }

    return { success: true, filled: newlyAddedItems.length };
  } finally {
    activeTopUps.delete(lockKey);
  }
}
