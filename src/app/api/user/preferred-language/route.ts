import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SUPPORTED_LANGUAGES } from "@/lib/validators/submission";

const languagePreferenceSchema = z.object({
  userId: z.string(),
  language: z.enum(SUPPORTED_LANGUAGES),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { preferredLanguage: true },
  });

  return Response.json({ language: user?.preferredLanguage ?? null });
}

export async function PATCH(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = languagePreferenceSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid language preference" }, { status: 400 });
  }
  if (parsed.data.userId !== session.user.id) {
    return Response.json({ error: "The signed-in account changed" }, { status: 403 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { preferredLanguage: parsed.data.language },
    select: { id: true },
  });

  return Response.json({ language: parsed.data.language });
}
