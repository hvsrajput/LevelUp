// =============================================================================
// Catalog API: GET /api/catalog (Query and Filter Seeded Problems)
// =============================================================================

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getCatalogProblems, getUnsolvedCatalogForUser } from "@/lib/catalog/service";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);

  const topic = searchParams.get("topic") || undefined;
  const difficulty = (searchParams.get("difficulty") || undefined) as
    | "EASY"
    | "MEDIUM"
    | "HARD"
    | undefined;
  const search = searchParams.get("search") || undefined;
  const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 24, 1), 100);
  const page = Math.max(Number(searchParams.get("page")) || 1, 1);
  const offset = searchParams.has("offset")
    ? Number(searchParams.get("offset"))
    : (page - 1) * limit;

  try {
    const session = await auth();
    const userId = session?.user?.id;

    if (userId) {
      const result = await getUnsolvedCatalogForUser(
        userId,
        {
          topic,
          difficulty,
          search,
          limit,
          offset,
        },
        page
      );
      return NextResponse.json(result);
    }

    const result = await getCatalogProblems({
      topic,
      difficulty,
      search,
      limit,
      offset,
    });

    return NextResponse.json({
      ...result,
      page,
      pageSize: limit,
      totalPages: Math.ceil(result.total / limit) || 1,
    });
  } catch (error) {
    console.error("Failed to query catalog:", error);
    return NextResponse.json(
      { error: "Failed to fetch catalog problems" },
      { status: 500 }
    );
  }
}
