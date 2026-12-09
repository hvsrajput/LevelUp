import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import {
  addSharedProblem,
  addSharedProblems,
  listSharedProblems,
  SharedProblemError,
  solveSharedProblem,
} from "@/lib/groups/shared-problems";
import { MAX_GROUP_PROBLEMS_PER_BATCH } from "@/lib/groups/bulk-sharing";
import { safeRevalidatePath } from "@/lib/server-utils";

type Context = { params: Promise<{ id: string }> };

const problemIdSchema = z.string().trim().min(1).max(100);
const addSchema = z.union([
  z.strictObject({ problemId: problemIdSchema }),
  z.strictObject({ problemIds: z.array(problemIdSchema).min(1).max(MAX_GROUP_PROBLEMS_PER_BATCH) }),
  z.strictObject({ url: z.string().trim().min(1).max(2048) }),
]);
const solveSchema = z.strictObject({ groupProblemId: z.string().trim().min(1).max(100) });
const pageSchema = z.coerce.number().int().min(1).max(1_000_000);

function requestError(error: unknown, fallback: string) {
  if (error instanceof SharedProblemError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

export async function GET(request: Request, { params }: Context) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const page = pageSchema.safeParse(new URL(request.url).searchParams.get("page") ?? 1);
  if (!page.success) return NextResponse.json({ error: "Invalid page." }, { status: 400 });

  const { id } = await params;
  try {
    return NextResponse.json(await listSharedProblems(id, session.user.id, page.data));
  } catch (error) {
    return requestError(error, "Could not load shared problems. Try again.");
  }
}

export async function POST(request: Request, { params }: Context) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const input = addSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return NextResponse.json({ error: `Choose up to ${MAX_GROUP_PROBLEMS_PER_BATCH} personal problems or enter a LeetCode problem link.` }, { status: 400 });
  }

  const { id } = await params;
  try {
    if ("problemIds" in input.data) {
      const results = await addSharedProblems(id, session.user.id, input.data.problemIds);
      return NextResponse.json({ results });
    }
    const result = await addSharedProblem(id, session.user.id, input.data);
    return NextResponse.json(result, { status: result.added ? 201 : 200 });
  } catch (error) {
    return requestError(error, "Could not add the shared problem. Try again.");
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const input = solveSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose a shared problem." }, { status: 400 });

  const { id } = await params;
  try {
    await solveSharedProblem(id, input.data.groupProblemId, session.user.id);
    safeRevalidatePath("/problems");
    safeRevalidatePath("/roadmap");
    safeRevalidatePath("/");
    return NextResponse.json({ status: "SOLVED" });
  } catch (error) {
    return requestError(error, "Could not mark this problem solved. Try again.");
  }
}
