// =============================================================================
// LeetCode Resolution API: POST (Batch Chunk of Unresolved Titles)
// =============================================================================

import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { resolveTitlesChunk } from "@/lib/custom-roadmap/leetcode-resolver";

export const maxDuration = 30;

const resolveLeetCodeSchema = z.object({
  titles: z
    .array(z.string().min(1, "Title must not be empty"))
    .min(1, "At least one title is required")
    .max(25, "Maximum 25 titles per resolution chunk"),
});

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = resolveLeetCodeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { titles } = parsed.data;
    const resolutions = await resolveTitlesChunk(titles, 3);

    return NextResponse.json({ resolutions });
  } catch (error) {
    console.error("Failed to resolve titles with LeetCode:", error);
    return NextResponse.json(
      { error: "Failed to resolve titles with LeetCode" },
      { status: 500 }
    );
  }
}
