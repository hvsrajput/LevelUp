// =============================================================================
// Roadmap Problem Proposals: Sourcing, Caching & Verification (Change 3)
// =============================================================================

import { prisma } from "@/lib/prisma";
import { getLeetCodeClient } from "@/lib/leetcode/client";
import type { LeetCodeTagProblem } from "@/lib/leetcode/types";
import { type CatalogProblemItem } from "@/lib/catalog/catalog-data";
import { generateCatalogSlug } from "@/lib/catalog/dedup";
import { generateShortCode } from "@/lib/utils";

export interface ProposedProblem {
  questionNumber: number;
  title: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topic: string;
  weekNumber: number;
  dayNumber: number;
}

export interface RoadmapProposal {
  reason: string;
  totalShortfall: number;
  problems: ProposedProblem[];
}

export interface ShortfallSlot {
  weekNumber: number;
  dayNumber: number; // 1..7
  topicName: string;
  targetDifficulty: "EASY" | "MEDIUM" | "HARD";
}

// Map application topic names to official LeetCode tag slugs
export const TOPIC_TO_LEETCODE_TAG: Record<string, string> = {
  "heap": "heap-priority-queue",
  "priority queue": "heap-priority-queue",
  "heap / priority queue": "heap-priority-queue",
  "heap (priority queue)": "heap-priority-queue",
  "graph": "graph",
  "graphs": "graph",
  "dynamic programming": "dynamic-programming",
  "dp": "dynamic-programming",
  "backtracking": "backtracking",
  "trie": "trie",
  "tries": "trie",
  "monotonic stack": "monotonic-stack",
  "sliding window": "sliding-window",
  "two pointers": "two-pointers",
  "binary search": "binary-search",
  "linked list": "linked-list",
  "tree": "tree",
  "trees": "tree",
  "binary tree": "binary-tree",
  "array": "array",
  "arrays": "array",
  "string": "string",
  "strings": "string",
  "hash table": "hash-table",
  "stack": "stack",
  "queue": "queue",
  "bit manipulation": "bit-manipulation",
  "greedy": "greedy",
  "union find": "union-find",
};

// Curated static problem list for patterns without an official LeetCode tag
export const CURATED_PATTERN_PROBLEMS: Record<
  string,
  Array<{ number: number; title: string; difficulty: "EASY" | "MEDIUM" | "HARD"; topic: string }>
> = {
  "intervals": [
    { number: 56, title: "Merge Intervals", difficulty: "MEDIUM", topic: "Intervals" },
    { number: 57, title: "Insert Interval", difficulty: "MEDIUM", topic: "Intervals" },
    { number: 435, title: "Non-overlapping Intervals", difficulty: "MEDIUM", topic: "Intervals" },
    { number: 452, title: "Minimum Number of Arrows to Burst Balloons", difficulty: "MEDIUM", topic: "Intervals" },
    { number: 252, title: "Meeting Rooms", difficulty: "EASY", topic: "Intervals" },
    { number: 253, title: "Meeting Rooms II", difficulty: "MEDIUM", topic: "Intervals" },
  ],
  "advanced graphs": [
    { number: 1584, title: "Min Cost to Connect All Points", difficulty: "MEDIUM", topic: "Advanced Graphs" },
    { number: 743, title: "Network Delay Time", difficulty: "MEDIUM", topic: "Advanced Graphs" },
    { number: 787, title: "Cheapest Flights Within K Stops", difficulty: "MEDIUM", topic: "Advanced Graphs" },
    { number: 332, title: "Reconstruct Itinerary", difficulty: "HARD", topic: "Advanced Graphs" },
    { number: 778, title: "Swim in Rising Water", difficulty: "HARD", topic: "Advanced Graphs" },
  ],
  "topological sort": [
    { number: 207, title: "Course Schedule", difficulty: "MEDIUM", topic: "Topological Sort" },
    { number: 210, title: "Course Schedule II", difficulty: "MEDIUM", topic: "Topological Sort" },
    { number: 310, title: "Minimum Height Trees", difficulty: "MEDIUM", topic: "Topological Sort" },
    { number: 802, title: "Find Eventual Safe States", difficulty: "MEDIUM", topic: "Topological Sort" },
  ],
};

// 24-hour candidate cache per topic tag
interface CachedCandidateGroup {
  timestamp: number;
  candidates: LeetCodeTagProblem[];
}
const tagCandidateCache = new Map<string, CachedCandidateGroup>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function clearCandidateCacheForTesting() {
  tagCandidateCache.clear();
}

/**
 * Fetch candidate problems for a topic tag, using the 24-hour cache and short timeouts.
 */
export async function getCandidatesForTopic(topic: string): Promise<LeetCodeTagProblem[]> {
  const normTopic = topic.toLowerCase().trim();
  const cached = tagCandidateCache.get(normTopic);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.candidates;
  }

  const client = getLeetCodeClient();
  const tagSlug = TOPIC_TO_LEETCODE_TAG[normTopic];

  let candidates: LeetCodeTagProblem[] = [];

  if (tagSlug) {
    try {
      candidates = await client.getProblemsByTag(tagSlug, 40);
    } catch {
      candidates = [];
    }
  }

  // Fallback to curated pattern list if LeetCode tag query returned nothing
  if (candidates.length === 0) {
    const staticList = CURATED_PATTERN_PROBLEMS[normTopic];
    if (staticList) {
      candidates = staticList.map((p) => ({
        questionId: p.number,
        title: p.title,
        titleSlug: generateCatalogSlug(p.title),
        difficulty: p.difficulty,
        paidOnly: false,
        topicTags: [p.topic],
      }));
    }
  }

  // Cache candidate list for 24 hours
  if (candidates.length > 0) {
    tagCandidateCache.set(normTopic, {
      timestamp: Date.now(),
      candidates,
    });
  }

  return candidates;
}

/**
 * Strips HTML tags and entities from raw problem statements
 */
export function sanitizeProblemDescription(html: string): string {
  if (!html) return "";
  return html
    .replace(/<pre>[\s\S]*?<\/pre>/gi, (match) => match.replace(/<[^>]+>/g, ""))
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Analyzes shortfalls in a roadmap plan and selects verified LeetCode candidates to propose.
 */
export async function generateProposalForShortfalls(options: {
  shortfalls: ShortfallSlot[];
  catalogPool: CatalogProblemItem[];
  userSolvedLcIds: Set<number>;
  userSolvedTitles: Set<string>;
}): Promise<RoadmapProposal | null> {
  const { shortfalls, catalogPool, userSolvedLcIds, userSolvedTitles } = options;

  if (shortfalls.length === 0) return null;

  // Track problems already in catalog
  const catalogLcIds = new Set<number>();
  const catalogTitles = new Set<string>();
  for (const c of catalogPool) {
    if (c.leetcodeQuestionId != null) catalogLcIds.add(c.leetcodeQuestionId);
    if (c.title) catalogTitles.add(c.title.toLowerCase().trim());
  }

  const proposedProblems: ProposedProblem[] = [];
  const selectedQuestionNumbers = new Set<number>();

  for (const slot of shortfalls) {
    const candidates = await getCandidatesForTopic(slot.topicName);

    // Filter out: paid-only, user-solved, in-catalog, and already allocated
    const eligible = candidates.filter((c) => {
      if (c.paidOnly) return false;
      if (selectedQuestionNumbers.has(c.questionId)) return false;
      if (userSolvedLcIds.has(c.questionId)) return false;
      if (catalogLcIds.has(c.questionId)) return false;
      const lower = c.title.toLowerCase().trim();
      if (userSolvedTitles.has(lower)) return false;
      if (catalogTitles.has(lower)) return false;
      return true;
    });

    if (eligible.length === 0) continue;

    // Ramp difficulty: match targetDifficulty if possible, or fallback to closest
    let matched = eligible.find((c) => c.difficulty === slot.targetDifficulty);
    if (!matched) {
      if (slot.targetDifficulty === "EASY") {
        matched = eligible.find((c) => c.difficulty === "MEDIUM") || eligible[0];
      } else if (slot.targetDifficulty === "HARD") {
        matched = eligible.find((c) => c.difficulty === "MEDIUM") || eligible[0];
      } else {
        matched = eligible[0];
      }
    }

    if (matched) {
      selectedQuestionNumbers.add(matched.questionId);
      proposedProblems.push({
        questionNumber: matched.questionId,
        title: matched.title,
        difficulty: matched.difficulty,
        topic: slot.topicName,
        weekNumber: slot.weekNumber,
        dayNumber: slot.dayNumber,
      });
    }
  }

  if (proposedProblems.length === 0) {
    return null;
  }

  return {
    reason: `We found ${proposedProblems.length} canonical LeetCode problem(s) to complete your curriculum.`,
    totalShortfall: shortfalls.length,
    problems: proposedProblems,
  };
}

export interface ImportBatchReport {
  imported: number[];
  alreadyExisted: number[];
  failed: Array<{ questionNumber: number; reason: string }>;
}

/**
 * Imports selected LeetCode problems into the user's normal problem tracker.
 */
export async function importRoadmapProblems(
  userId: string,
  questionNumbers: number[]
): Promise<ImportBatchReport> {
  const client = getLeetCodeClient();
  const report: ImportBatchReport = { imported: [], alreadyExisted: [], failed: [] };

  for (const questionNumber of new Set(questionNumbers)) {
    try {
      const tracked = await prisma.problem.findUnique({
        where: { userId_leetcodeQuestionId: { userId, leetcodeQuestionId: questionNumber } },
        select: { id: true },
      });
      if (tracked) {
        report.alreadyExisted.push(questionNumber);
        continue;
      }

      const catalog = await prisma.catalogProblem.findUnique({
        where: { leetcodeQuestionId: questionNumber },
      });
      const details = catalog ? null : (
        await client.getProblemByNumber(questionNumber) ??
        await client.getProblemByNumber(questionNumber)
      );
      const metadata = catalog ?? details;
      if (!metadata || (!catalog && details?.questionId !== questionNumber)) {
        throw new Error(`Question #${questionNumber} could not be found`);
      }

      const title = metadata.title;
      const titleSlug = catalog?.slug || details?.titleSlug || generateCatalogSlug(title);
      const description = catalog?.summary || (details && sanitizeProblemDescription(details.content)) || title;
      const existing = await prisma.problem.findFirst({
        where: {
          userId,
          leetcodeQuestionId: null,
          OR: [
            { titleSlug },
            { title: { equals: title, mode: "insensitive" } },
          ],
        },
      });
      if (existing) {
        await prisma.problem.update({
          where: { id: existing.id },
          data: {
            leetcodeQuestionId: questionNumber,
            titleSlug,
            catalogProblemId: catalog?.id,
          },
        });
        report.alreadyExisted.push(questionNumber);
        continue;
      }

      const { count } = await prisma.problem.createMany({
        data: [{
          userId,
          title,
          description,
          difficulty: metadata.difficulty,
          source: "LEETCODE",
          status: "UNSOLVED",
          shortCode: generateShortCode(),
          leetcodeQuestionId: questionNumber,
          titleSlug,
          catalogProblemId: catalog?.id,
        }],
        skipDuplicates: true,
      });
      (count > 0 ? report.imported : report.alreadyExisted).push(questionNumber);
    } catch (error) {
      report.failed.push({
        questionNumber,
        reason: error instanceof Error ? error.message : "Import failed",
      });
    }
  }

  return report;
}
