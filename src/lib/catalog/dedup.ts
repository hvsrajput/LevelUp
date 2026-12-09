// =============================================================================
// Catalog Deduplication & Reference Merge Logic
// =============================================================================

import type { ProblemStatus } from "@prisma/client";

export interface DeduplicationCatalogItem {
  id: string;
  title: string;
  slug?: string | null;
  leetcodeQuestionId?: number | null;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topicTags: string[];
  patternTag?: string | null;
  summary: string;
  createdAt?: Date;
}

export interface DeduplicationProblemItem {
  id: string;
  userId: string;
  catalogProblemId?: string | null;
  status: ProblemStatus;
  solvedAt?: Date | null;
  submissions?: Array<{ id: string; problemId: string }>;
  testCases?: Array<{ id: string; problemId: string }>;
  topics?: Array<{ problemId: string; topicId: string }>;
}

export interface DeduplicationRoadmapItem {
  id: string;
  problemIds: string[];
}

export interface DeduplicationDailyQuestion {
  id: string;
  catalogProblemId?: string | null;
}

export interface MergeCatalogResult {
  catalog: DeduplicationCatalogItem[];
  problems: DeduplicationProblemItem[];
  roadmapItems: DeduplicationRoadmapItem[];
  dailyQuestions: DeduplicationDailyQuestion[];
  mergedGroupsCount: number;
  deletedCatalogCount: number;
  mergedUserProblemsCount: number;
}

/**
 * Filter out any internal tags starting with "#" or "imported-from-leetcode"
 */
export function sanitizeCatalogTags(tags: string[]): string[] {
  return tags
    .map((t) => (typeof t === "string" ? t.trim() : ""))
    .filter((t) => t.length > 0 && !t.startsWith("#") && t !== "imported-from-leetcode");
}

/**
 * Sanitize patternTag so internal tags are never exposed
 */
export function sanitizePatternTag(patternTag?: string | null): string | null {
  if (!patternTag) return null;
  const trimmed = patternTag.trim();
  if (trimmed.startsWith("#") || trimmed === "imported-from-leetcode") {
    return null;
  }
  return trimmed;
}

/**
 * Generates a clean URL slug from a title
 */
export function generateCatalogSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Merges duplicate catalog rows and updates all references in one atomic pass.
 */
export function mergeCatalogDuplicates(params: {
  catalog: DeduplicationCatalogItem[];
  problems: DeduplicationProblemItem[];
  roadmapItems: DeduplicationRoadmapItem[];
  dailyQuestions: DeduplicationDailyQuestion[];
}): MergeCatalogResult {
  const { catalog, problems, roadmapItems, dailyQuestions } = params;

  // 1. Group catalog items by leetcodeQuestionId or normalized title
  const groups = new Map<string, DeduplicationCatalogItem[]>();

  for (const item of catalog) {
    const key =
      item.leetcodeQuestionId != null
        ? `lc:${item.leetcodeQuestionId}`
        : `title:${item.title.toLowerCase().trim()}`;

    const existing = groups.get(key) || [];
    existing.push(item);
    groups.set(key, existing);
  }

  // 2. For each duplicate group, pick the richest row:
  // - Longest description (summary)
  // - Most topics (clean topicTags)
  // - Earliest createdAt
  const dupToKeptId = new Map<string, string>();
  const keptCatalogItems: DeduplicationCatalogItem[] = [];
  let mergedGroupsCount = 0;
  let deletedCatalogCount = 0;

  for (const [, group] of groups) {
    if (group.length > 1) {
      mergedGroupsCount++;
      deletedCatalogCount += group.length - 1;

      // Sort: richest first
      group.sort((a, b) => {
        const aTopics = sanitizeCatalogTags(a.topicTags).length;
        const bTopics = sanitizeCatalogTags(b.topicTags).length;
        if (bTopics !== aTopics) return bTopics - aTopics;

        const aLen = (a.summary || "").length;
        const bLen = (b.summary || "").length;
        if (bLen !== aLen) return bLen - aLen;

        const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return aTime - bTime;
      });

      const kept = group[0];
      for (let i = 1; i < group.length; i++) {
        dupToKeptId.set(group[i].id, kept.id);
      }

      keptCatalogItems.push({
        ...kept,
        slug: kept.slug || generateCatalogSlug(kept.title),
        topicTags: sanitizeCatalogTags(kept.topicTags),
        patternTag: sanitizePatternTag(kept.patternTag),
      });
    } else {
      const single = group[0];
      keptCatalogItems.push({
        ...single,
        slug: single.slug || generateCatalogSlug(single.title),
        topicTags: sanitizeCatalogTags(single.topicTags),
        patternTag: sanitizePatternTag(single.patternTag),
      });
    }
  }

  // 3. Repoint DailyQuestion.catalogProblemId
  const updatedDailyQuestions = dailyQuestions.map((dq) => {
    if (dq.catalogProblemId && dupToKeptId.has(dq.catalogProblemId)) {
      return {
        ...dq,
        catalogProblemId: dupToKeptId.get(dq.catalogProblemId)!,
      };
    }
    return dq;
  });

  // 4. Repoint RoadmapItem.problemIds
  const updatedRoadmapItems = roadmapItems.map((ri) => {
    const newProblemIds: string[] = [];
    const seen = new Set<string>();

    for (const pid of ri.problemIds) {
      const targetId = dupToKeptId.get(pid) || pid;
      if (!seen.has(targetId)) {
        seen.add(targetId);
        newProblemIds.push(targetId);
      }
    }

    return {
      ...ri,
      problemIds: newProblemIds,
    };
  });

  // 5. Repoint Problem.catalogProblemId & merge user conflicts
  // A conflict occurs if user U has a Problem for dup_id AND a Problem for kept_id
  const userProblemsByKeptId = new Map<string, DeduplicationProblemItem>();
  const finalProblems: DeduplicationProblemItem[] = [];
  let mergedUserProblemsCount = 0;

  // First pass: identify problems already pointing to kept rows
  for (const p of problems) {
    if (p.catalogProblemId && !dupToKeptId.has(p.catalogProblemId)) {
      userProblemsByKeptId.set(`${p.userId}:${p.catalogProblemId}`, p);
      finalProblems.push(p);
    }
  }

  // Second pass: handle problems pointing to duplicate rows
  for (const p of problems) {
    if (!p.catalogProblemId || !dupToKeptId.has(p.catalogProblemId)) {
      if (!p.catalogProblemId) {
        finalProblems.push(p);
      }
      continue;
    }

    const keptCatalogId = dupToKeptId.get(p.catalogProblemId)!;
    const conflictKey = `${p.userId}:${keptCatalogId}`;
    const existingKeptProblem = userProblemsByKeptId.get(conflictKey);

    if (existingKeptProblem) {
      // Merge into existing kept problem!
      mergedUserProblemsCount++;
      if (p.status === "SOLVED" && existingKeptProblem.status !== "SOLVED") {
        existingKeptProblem.status = "SOLVED";
        existingKeptProblem.solvedAt = p.solvedAt || new Date();
      }

      // Repoint submissions
      if (p.submissions && existingKeptProblem.submissions) {
        for (const sub of p.submissions) {
          existingKeptProblem.submissions.push({ ...sub, problemId: existingKeptProblem.id });
        }
      }

      // Repoint test cases
      if (p.testCases && existingKeptProblem.testCases) {
        for (const tc of p.testCases) {
          existingKeptProblem.testCases.push({ ...tc, problemId: existingKeptProblem.id });
        }
      }

      // Merge topics
      if (p.topics && existingKeptProblem.topics) {
        const existingTopicIds = new Set(existingKeptProblem.topics.map((t) => t.topicId));
        for (const top of p.topics) {
          if (!existingTopicIds.has(top.topicId)) {
            existingTopicIds.add(top.topicId);
            existingKeptProblem.topics.push({ problemId: existingKeptProblem.id, topicId: top.topicId });
          }
        }
      }
      // p is omitted (merged into existingKeptProblem)
    } else {
      // No conflict for this user: repoint catalogProblemId to keptCatalogId
      const repointed = {
        ...p,
        catalogProblemId: keptCatalogId,
      };
      userProblemsByKeptId.set(conflictKey, repointed);
      finalProblems.push(repointed);
    }
  }

  return {
    catalog: keptCatalogItems,
    problems: finalProblems,
    roadmapItems: updatedRoadmapItems,
    dailyQuestions: updatedDailyQuestions,
    mergedGroupsCount,
    deletedCatalogCount,
    mergedUserProblemsCount,
  };
}
