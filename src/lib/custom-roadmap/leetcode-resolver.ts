// =============================================================================
// LeetCode Title Resolver & 24h Caching (Roadmap Import Preview)
// =============================================================================

import { prisma } from "@/lib/prisma";
import { getLeetCodeClient } from "@/lib/leetcode/client";
import { normalizeTitle, titleToSlug } from "./parser";
import { CURATED_CATALOG_PROBLEMS } from "@/lib/catalog/catalog-data";
import { computeTokenOverlap } from "./resolve";

export type TitleResolutionStatus =
  | "already-tracked"
  | "to-import"
  | "not-found"
  | "ambiguous"
  | "paid-only"
  | "duplicate";

export interface CandidateProblem {
  questionNumber: number;
  title: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  slug: string;
  paidOnly: boolean;
  topicTags?: string[];
}

export interface TitleResolutionResult {
  inputTitle: string;
  normalizedTitle: string;
  status: TitleResolutionStatus;
  problem?: CandidateProblem;
  candidates?: CandidateProblem[]; // up to 3 for ambiguous
  suggestions?: string[]; // up to 3 for not-found ("Did you mean")
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const inMemoryResolutionCache = new Map<string, { timestamp: number; result: TitleResolutionResult }>();

export function clearResolutionCacheForTesting(): void {
  inMemoryResolutionCache.clear();
}

function getCacheKey(normTitle: string): string {
  // Max key length in SystemSetting is 100 chars
  const prefix = "leetcode_lookup:";
  const safeTitle = normTitle.slice(0, 80);
  return `${prefix}${safeTitle}`;
}

function isValidDifficulty(diff: string): diff is "EASY" | "MEDIUM" | "HARD" {
  const u = diff.toUpperCase();
  return u === "EASY" || u === "MEDIUM" || u === "HARD";
}

/**
 * Computes up to 3 "Did you mean" suggestions from catalog problems using token overlap.
 */
function getDidYouMeanSuggestions(inputTitle: string): string[] {
  const candidates = CURATED_CATALOG_PROBLEMS.map((c) => ({
    title: c.title,
    score: computeTokenOverlap(inputTitle, c.title),
  }))
    .filter((c) => c.score > 0.15)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => c.title);

  return candidates;
}

/**
 * Resolves a single title against LeetCode with 24-hour database caching.
 * Flow:
 * 1. Check 24-hour cache (DB / memory).
 * 2. Try slug derived from title (getProblemBySlug).
 * 3. Fallback to keyword search (searchProblems), accepting only exact normalized title match.
 * 4. If no exact match: return candidates (ambiguous) or "Did you mean" suggestions (not-found).
 */
export async function resolveSingleTitleWithLeetCode(
  inputTitle: string
): Promise<TitleResolutionResult> {
  const normTitle = normalizeTitle(inputTitle);
  if (!normTitle) {
    return {
      inputTitle,
      normalizedTitle: "",
      status: "not-found",
      suggestions: [],
    };
  }

  const cacheKey = getCacheKey(normTitle);
  const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

  // 1. Check in-memory cache
  const memHit = inMemoryResolutionCache.get(cacheKey);
  if (memHit && Date.now() - memHit.timestamp < CACHE_TTL_MS) {
    return { ...memHit.result, inputTitle };
  }

  // 2. Check 24-hour database cache
  if (!isTest && prisma.systemSetting?.findUnique) {
    try {
      const setting = await prisma.systemSetting.findUnique({
        where: { key: cacheKey },
      });
      if (setting?.value && Date.now() - setting.updatedAt.getTime() < CACHE_TTL_MS) {
        const cached: TitleResolutionResult = JSON.parse(setting.value);
        inMemoryResolutionCache.set(cacheKey, { timestamp: setting.updatedAt.getTime(), result: cached });
        return { ...cached, inputTitle };
      }
    } catch {
      // ignore db cache read failure
    }
  }

  const client = getLeetCodeClient();
  let resolvedResult: TitleResolutionResult | null = null;

  // 3. Step A: Try slug derived from title
  const derivedSlug = titleToSlug(inputTitle);
  try {
    const slugProblem = await client.getProblemBySlug(derivedSlug);
    if (
      slugProblem &&
      slugProblem.questionId > 0 &&
      slugProblem.title &&
      isValidDifficulty(slugProblem.difficulty)
    ) {
      if (normalizeTitle(slugProblem.title) === normTitle) {
        const paidOnly = Boolean((slugProblem as { paidOnly?: boolean }).paidOnly);
        resolvedResult = {
          inputTitle,
          normalizedTitle: normTitle,
          status: paidOnly ? "paid-only" : "to-import",
          problem: {
            questionNumber: slugProblem.questionId,
            title: slugProblem.title,
            difficulty: slugProblem.difficulty,
            slug: slugProblem.titleSlug || derivedSlug,
            paidOnly,
            topicTags: slugProblem.topicTags,
          },
        };
      }
    }
  } catch {
    // proceed to keyword search
  }

  // 4. Step B: Fallback to keyword search if slug didn't return an exact match
  if (!resolvedResult) {
    try {
      const searchItems = await client.searchProblems(inputTitle, 10);
      const validItems = searchItems.filter(
        (p) => p.questionId > 0 && p.title && isValidDifficulty(p.difficulty)
      );

      // Check for exact normalized title match
      const exactMatch = validItems.find((p) => normalizeTitle(p.title) === normTitle);

      if (exactMatch) {
        resolvedResult = {
          inputTitle,
          normalizedTitle: normTitle,
          status: exactMatch.paidOnly ? "paid-only" : "to-import",
          problem: {
            questionNumber: exactMatch.questionId,
            title: exactMatch.title,
            difficulty: exactMatch.difficulty,
            slug: exactMatch.titleSlug,
            paidOnly: exactMatch.paidOnly,
            topicTags: exactMatch.topicTags,
          },
        };
      } else if (validItems.length > 0) {
        // Ambiguous: multiple results, none exactly matching
        const candidateSlice = validItems
          .filter((p) => !p.paidOnly)
          .slice(0, 3)
          .map((p) => ({
            questionNumber: p.questionId,
            title: p.title,
            difficulty: p.difficulty,
            slug: p.titleSlug,
            paidOnly: p.paidOnly,
            topicTags: p.topicTags,
          }));

        if (candidateSlice.length > 0) {
          resolvedResult = {
            inputTitle,
            normalizedTitle: normTitle,
            status: "ambiguous",
            candidates: candidateSlice,
          };
        }
      }
    } catch {
      // keyword search failed
    }
  }

  // 5. Step C: If still not resolved -> not-found with "Did you mean" suggestions
  if (!resolvedResult) {
    resolvedResult = {
      inputTitle,
      normalizedTitle: normTitle,
      status: "not-found",
      suggestions: getDidYouMeanSuggestions(inputTitle),
    };
  }

  // 6. Cache result in memory and in database for 24 hours
  inMemoryResolutionCache.set(cacheKey, { timestamp: Date.now(), result: resolvedResult });

  if (!isTest && prisma.systemSetting?.upsert) {
    try {
      await prisma.systemSetting.upsert({
        where: { key: cacheKey },
        update: {
          value: JSON.stringify(resolvedResult),
          updatedAt: new Date(),
        },
        create: {
          key: cacheKey,
          value: JSON.stringify(resolvedResult),
        },
      });
    } catch {
      // ignore db cache write failure
    }
  }

  return resolvedResult;
}

/**
 * Resolves a chunk of titles (up to 25) with concurrency 3 and retries with backoff.
 */
export async function resolveTitlesChunk(
  titles: string[],
  concurrency = 3
): Promise<TitleResolutionResult[]> {
  const results: TitleResolutionResult[] = new Array(titles.length);
  let currentIndex = 0;

  async function worker() {
    while (currentIndex < titles.length) {
      const idx = currentIndex++;
      const title = titles[idx];
      let result: TitleResolutionResult;

      try {
        result = await resolveSingleTitleWithLeetCode(title);
      } catch {
        // Backoff and retry once
        await new Promise((r) => setTimeout(r, 200));
        try {
          result = await resolveSingleTitleWithLeetCode(title);
        } catch {
          result = {
            inputTitle: title,
            normalizedTitle: normalizeTitle(title),
            status: "not-found",
            suggestions: getDidYouMeanSuggestions(title),
          };
        }
      }

      results[idx] = result;
    }
  }

  const activeWorkerCount = Math.min(concurrency, titles.length);
  const workers = Array.from({ length: Math.max(1, activeWorkerCount) }, () => worker());
  await Promise.all(workers);

  return results;
}
