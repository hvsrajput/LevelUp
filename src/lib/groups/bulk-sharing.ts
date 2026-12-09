export const MAX_GROUP_PROBLEMS_PER_BATCH = 25;

export type GroupShareResult =
  | { problemId: string; status: "added" | "alreadyShared" }
  | { problemId: string; status: "failed"; reason: string };
