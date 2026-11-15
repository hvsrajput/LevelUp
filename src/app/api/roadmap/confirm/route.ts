// =============================================================================
// Roadmap Confirm API: Import Selected Problems & Finalize Draft Roadmap
// =============================================================================

import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getUserRoadmapWithProgress,
  scheduleRoadmapProblems,
  persistActiveRoadmap,
  type RoadmapWeeklyPlan,
} from "@/lib/recommendations/roadmap";
import {
  importProblemsToCatalog,
  type ImportBatchReport,
  type ProposedProblem,
} from "@/lib/recommendations/roadmap-proposals";
import { checkRoadmapRateLimit } from "@/app/api/roadmap/route";
import { getUnsolvedCatalogForUser } from "@/lib/catalog/service";
import { getTodayInTimezone, DEFAULT_TIMEZONE } from "@/lib/date";

export const maxDuration = 60;

const confirmRoadmapSchema = z.object({
  draftId: z.string().min(1, "Draft ID is required"),
  selectedNumbers: z.array(z.number().int().positive()),
});

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Rate limit
  const rateLimit = checkRoadmapRateLimit(session.user.id);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit reached. Please wait ${rateLimit.retryAfter || 15} seconds before proceeding.`,
      },
      { status: 429 }
    );
  }

  try {
    const json = await req.json();
    const parsed = confirmRoadmapSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { draftId, selectedNumbers } = parsed.data;

    // 1. Cap at 60 problems per roadmap
    if (selectedNumbers.length > 60) {
      return NextResponse.json(
        { error: "Exceeded maximum of 60 problems per roadmap" },
        { status: 400 }
      );
    }

    // 2. Fetch draft roadmap and verify ownership and non-active state
    const draft = await prisma.roadmap.findUnique({
      where: { id: draftId },
    });

    if (!draft || draft.userId !== session.user.id || draft.isActive) {
      return NextResponse.json(
        { error: "Draft roadmap not found or already finalized" },
        { status: 404 }
      );
    }

    const customDraft = draft.customDraft as {
      type?: string;
      expiresAt?: number;
      weeklyPlan?: RoadmapWeeklyPlan;
      proposal?: { problems: ProposedProblem[] };
      startDate?: string;
    } | null;

    if (!customDraft || customDraft.type !== "ROADMAP_PROPOSAL_DRAFT" || !customDraft.weeklyPlan) {
      return NextResponse.json(
        { error: "Invalid roadmap draft data" },
        { status: 400 }
      );
    }

    // Check expiry
    if (customDraft.expiresAt && Date.now() > customDraft.expiresAt) {
      return NextResponse.json(
        { error: "Draft roadmap has expired. Please create a new one." },
        { status: 400 }
      );
    }

    // 3. Security check: Validate that every number belongs to the draft proposal
    const proposalNumbers = new Set(
      (customDraft.proposal?.problems || []).map((p) => p.questionNumber)
    );
    for (const num of selectedNumbers) {
      if (!proposalNumbers.has(num)) {
        return NextResponse.json(
          { error: `Problem #${num} is not in the draft proposal` },
          { status: 400 }
        );
      }
    }

    // 4. Batch import selected problems into shared catalog (upserted by leetcodeQuestionId)
    let importReport: ImportBatchReport = {
      imported: [],
      alreadyExisted: [],
      failed: [],
    };

    if (selectedNumbers.length > 0) {
      importReport = await importProblemsToCatalog(selectedNumbers);
    }

    // 5. Fetch user's solved problems to exclude from candidate pool
    const solved = prisma.problem?.findMany
      ? await prisma.problem.findMany({
          where: { userId: session.user.id, status: "SOLVED" },
          select: { title: true },
        })
      : [];
    const solvedProblemTitles = Array.isArray(solved) ? solved.map((s) => s.title) : [];

    // 6. Complete syllabus using the enlarged catalog pool (NO LLM CALL)
    const unsolvedCatalog = await getUnsolvedCatalogForUser(session.user.id, { limit: 1000 }, 1, {
      userProblems: solvedProblemTitles.map((t) => ({ title: t, status: "SOLVED" })),
    });
    const enlargedPool = unsolvedCatalog.problems;

    const { items: syllabus, limitedTopicsNote } = scheduleRoadmapProblems({
      weeklyPlan: customDraft.weeklyPlan,
      solvedProblemTitles,
      catalogPool: enlargedPool,
      level: (draft.level as "beginner" | "intermediate" | "advanced") || "intermediate",
    });

    // 7. Persist active roadmap with scheduled items
    const startDate = customDraft.startDate || getTodayInTimezone(DEFAULT_TIMEZONE);
    await persistActiveRoadmap({
      userId: session.user.id,
      roadmapId: draft.id,
      title: draft.title,
      goal: draft.goal,
      level: draft.level,
      timeline: draft.timeline,
      limitedTopicsNote,
      syllabus,
      startDate,
    });

    // 8. Return refreshed roadmap and import report
    const refreshed = await getUserRoadmapWithProgress(session.user.id);
    return NextResponse.json({
      roadmap: refreshed,
      importReport,
    });
  } catch (error) {
    console.error("Failed to confirm roadmap proposal:", error);
    return NextResponse.json(
      { error: "Failed to confirm roadmap proposal" },
      { status: 500 }
    );
  }
}
