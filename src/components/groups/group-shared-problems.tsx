"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber } from "@/lib/display-format";
import type { SharedProblemRow } from "@/lib/groups/shared-problems";
import { GroupAddProblem } from "./group-add-problem";

type SharedProblemPage = {
  problems: SharedProblemRow[];
  totalPages: number;
  memberCount: number;
};

function ProblemTitle({ problem }: { problem: SharedProblemRow }) {
  const className = "rounded-sm font-semibold underline underline-offset-2 [overflow-wrap:anywhere] hover:text-primary";
  if (problem.myProblemId) {
    return <Link href={`/problems/${problem.myProblemId}`} className={className}>{problem.title}</Link>;
  }
  if (problem.url) return <a href={problem.url} target="_blank" rel="noopener noreferrer" className={className}>{problem.title}</a>;
  return <span className="font-semibold [overflow-wrap:anywhere]">{problem.title}</span>;
}

export function GroupSharedProblems({ groupId, onSolved }: { groupId: string; onSolved: () => void }) {
  const endpoint = `/api/groups/${encodeURIComponent(groupId)}/problems`;
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<SharedProblemPage & { page: number }>();
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [solvingId, setSolvingId] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`${endpoint}?page=${page}`, { signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load shared problems.");
        if (!controller.signal.aborted) {
          setData({ ...result, page });
          setLoadError("");
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Could not load shared problems.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [endpoint, page, refresh]);

  function loadAgain() {
    setLoadError("");
    setRefresh((value) => value + 1);
  }

  async function markSolved(problem: SharedProblemRow) {
    setSolvingId(problem.id);
    setActionError("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupProblemId: problem.id }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error ?? "Could not mark the problem solved.");
      }
      setMessage(`Marked ${problem.title} as solved in your tracker.`);
      loadAgain();
      onSolved();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not mark the problem solved.");
    } finally {
      setSolvingId(undefined);
    }
  }

  const current = data?.page === page ? data : undefined;
  return (
    <Card className="gap-0 rounded-xl p-0 shadow-xs">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b p-4 sm:p-5">
        <CardTitle id="group-shared-problems-heading" className="text-lg font-semibold">Shared Problems</CardTitle>
        <GroupAddProblem endpoint={endpoint} onAdded={(added) => {
          setPage(1);
          setMessage(added ? "Problem added to the group." : "This problem is already shared in the group.");
          loadAgain();
        }} />
      </CardHeader>
      <CardContent className="space-y-4 p-4 sm:p-5">
        {actionError && <p role="alert" className="text-sm text-destructive">{actionError}</p>}
        <p role="status" className={message ? "text-sm text-muted-foreground" : "sr-only"}>{message}</p>
        {loadError ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{loadError}</p>
            <Button type="button" variant="outline" size="sm" onClick={loadAgain}>Retry Loading Shared Problems</Button>
          </div>
        ) : !current ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="size-4 animate-spin" /> Loading shared problems…</p>
        ) : current.problems.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">No shared problems yet. Add one for your group to practice.</p>
        ) : (
          <>
            <table aria-labelledby="group-shared-problems-heading" className="w-full table-fixed text-left text-sm">
              <thead className="border-b bg-tint">
                <tr>
                  <th scope="col" className="w-[36%] px-2 py-2 sm:w-[27%] sm:px-3">Problem</th>
                  <th scope="col" className="hidden w-[12%] px-3 py-2 sm:table-cell">Difficulty</th>
                  <th scope="col" className="hidden w-[15%] px-3 py-2 sm:table-cell">Added By</th>
                  <th scope="col" className="w-[31%] px-2 py-2 sm:w-[24%] sm:px-3">Solved By</th>
                  <th scope="col" className="px-2 py-2 sm:px-3">Your Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {current.problems.map((problem) => {
                  const difficulty = problem.difficulty.toLowerCase() as "easy" | "medium" | "hard";
                  const status = problem.myStatus[0] + problem.myStatus.slice(1).toLowerCase();
                  return (
                    <tr key={problem.id} className="align-top">
                      <th scope="row" className="px-2 py-3 font-normal sm:px-3">
                        <ProblemTitle problem={problem} />
                        <div className="mt-1.5 space-y-1 sm:hidden">
                          <Badge variant={difficulty} className="capitalize">{difficulty}</Badge>
                          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Added by {problem.addedBy ?? "former member"}</p>
                        </div>
                      </th>
                      <td className="hidden px-3 py-3 sm:table-cell"><Badge variant={difficulty} className="capitalize">{difficulty}</Badge></td>
                      <td className="hidden px-3 py-3 [overflow-wrap:anywhere] sm:table-cell">{problem.addedBy ?? "Former Member"}</td>
                      <td className="px-2 py-3 [overflow-wrap:anywhere] sm:px-3">
                        {problem.solvers.length ? problem.solvers.map(({ name }) => name).join(", ") : "Nobody yet"}
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatNumber(problem.solvers.length)} of {formatNumber(current.memberCount)} {current.memberCount === 1 ? "member" : "members"}
                        </p>
                      </td>
                      <td className="space-y-1.5 px-2 py-3 sm:px-3">
                        {problem.myStatus === "SOLVED" ? <Badge variant="solved">Solved</Badge> : (
                          <>
                            <p className="text-muted-foreground">{status}</p>
                            <Button type="button" size="sm" variant="outline" className="h-auto min-h-8 max-w-full whitespace-normal px-2 text-xs" disabled={Boolean(solvingId)} onClick={() => void markSolved(problem)}>
                              {solvingId === problem.id ? "Saving…" : "Mark as Solved"}
                              <span className="sr-only"> ({problem.title})</span>
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {current.totalPages > 1 && (
              <nav aria-label="Shared Problems Pages" className="flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="outline" size="sm" disabled={page === 1 || Boolean(solvingId)} onClick={() => setPage((value) => value - 1)}>Previous</Button>
                <span className="text-sm text-muted-foreground">Page {page} of {current.totalPages}</span>
                <Button type="button" variant="outline" size="sm" disabled={page >= current.totalPages || Boolean(solvingId)} onClick={() => setPage((value) => value + 1)}>Next</Button>
              </nav>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
