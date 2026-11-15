// =============================================================================
// Catalog API: GET /api/catalog (Weekly 14-Challenge Catalog)
// =============================================================================

import { NextResponse, after } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getOrCreateWeeklyChallengeSet,
  runWeeklyCatalogTopUp,
} from "@/lib/catalog/weekly-challenge";
import { DEFAULT_TIMEZONE, sanitizeTimezone } from "@/lib/date";

export const maxDuration = 30;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const topic = searchParams.get("topic")?.toLowerCase().trim();
  const difficulty = searchParams.get("difficulty")?.toUpperCase();
  const search = searchParams.get("search")?.toLowerCase().trim();

  try {
    const session = await auth();
    const userId = session?.user?.id || "anonymous";

    const isTest = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
    let timeZone = DEFAULT_TIMEZONE;
    if (!isTest && session?.user?.id && prisma.user?.findUnique) {
      try {
        const u = await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { timezone: true },
        });
        if (u?.timezone) timeZone = sanitizeTimezone(u.timezone);
      } catch {
        // ignore
      }
    }

    const weeklySet = await getOrCreateWeeklyChallengeSet({
      userId,
      timeZone,
    });

    // When pool is short (< 14), trigger top-up in background after response is sent
    if (weeklySet.problems.length < 14) {
      try {
        after(async () => {
          try {
            await runWeeklyCatalogTopUp({
              userId,
              weekStart: weeklySet.weekStart,
              timeZone,
            });
          } catch {
            // Handled and logged inside runWeeklyCatalogTopUp
          }
        });
      } catch {
        // May be outside request lifecycle in unit tests calling GET directly
      }
    }

    let filtered = weeklySet.problems;

    if (difficulty && difficulty !== "ALL") {
      filtered = filtered.filter((p) => p.difficulty === difficulty);
    }
    if (topic && topic !== "all") {
      filtered = filtered.filter((p) =>
        p.topicTags.some((t) => t.toLowerCase().includes(topic))
      );
    }
    if (search) {
      filtered = filtered.filter(
        (p) =>
          p.title.toLowerCase().includes(search) ||
          p.summary.toLowerCase().includes(search) ||
          (p.patternTag && p.patternTag.toLowerCase().includes(search))
      );
    }

    return NextResponse.json({
      weekStart: weeklySet.weekStart,
      weekEnd: weeklySet.weekEnd,
      label: weeklySet.label,
      note: weeklySet.note,
      total: filtered.length,
      problems: filtered,
      allChallenges: weeklySet.problems,
    });
  } catch (error) {
    console.error("Failed to query catalog:", error);
    return NextResponse.json(
      { error: "Failed to fetch catalog problems" },
      { status: 500 }
    );
  }
}
