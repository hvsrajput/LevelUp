"use server";

import { auth } from "@/lib/auth";
import { safeRevalidatePath } from "@/lib/server-utils";
import {
  previewLeetCodeImport,
  confirmLeetCodeImport,
  type PreviewImportResult,
  type ConfirmImportResult,
} from "@/lib/leetcode/paste-import";
import {
  importProblemNumbersChunk,
  type ImportNumberChunkReport,
} from "@/lib/leetcode/sync-service";

/**
 * Server action to preview a pasted LeetCode JSON export
 */
export async function previewLeetCodeImportAction(
  rawJson: string
): Promise<PreviewImportResult> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("Unauthorized: You must be logged in to import problems.");
  }

  return previewLeetCodeImport(session.user.id, rawJson);
}

/**
 * Server action to batch insert confirmed LeetCode problems
 */
export async function confirmLeetCodeImportAction(
  rawJson: string
): Promise<ConfirmImportResult> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("Unauthorized: You must be logged in to import problems.");
  }

  return confirmLeetCodeImport(session.user.id, rawJson);
}

/**
 * Server action to import a chunk of at most 5 problem numbers
 */
export async function importProblemNumbersChunkAction(
  questionNumbers: number[]
): Promise<ImportNumberChunkReport> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error("Unauthorized: You must be logged in to import problems.");
  }
  if (!Array.isArray(questionNumbers) || questionNumbers.length === 0) {
    return { results: [] };
  }
  if (questionNumbers.length > 5) {
    throw new Error("Chunk size cannot exceed 5 numbers.");
  }

  const report = await importProblemNumbersChunk(session.user.id, questionNumbers);
  safeRevalidatePath("/problems");
  safeRevalidatePath("/roadmap");
  return report;
}
