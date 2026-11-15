// =============================================================================
// Roadmap Problem Catalog Ingestion API: POST (Batch Chunk of 10)
// =============================================================================

import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { importProblemsToCatalog } from "@/lib/recommendations/roadmap-proposals";

export const maxDuration = 30;

const importProblemsSchema = z.object({
  questionNumbers: z
    .array(z.number().int().positive())
    .min(1, "At least one question number is required")
    .max(10, "Maximum 10 problems per import chunk"),
});

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const parsed = importProblemsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { questionNumbers } = parsed.data;
    const report = await importProblemsToCatalog(questionNumbers);

    return NextResponse.json({ report });
  } catch (error) {
    console.error("Failed to import problems to catalog:", error);
    return NextResponse.json(
      { error: "Failed to import problems to catalog" },
      { status: 500 }
    );
  }
}
