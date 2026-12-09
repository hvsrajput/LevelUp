// =============================================================================
// Submission History Component
// =============================================================================

"use client";

import { useState } from "react";
import { useUrlValue } from "@/lib/use-url-value";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CodeViewer } from "@/components/code-viewer";
import { formatDate } from "@/lib/utils";
import { ChevronDown, ChevronUp, Code2, Clock, Cpu, Loader2 } from "lucide-react";

export interface SubmissionItem {
  id: string;
  language: string;
  code: string;
  runtime: string | null;
  memory: string | null;
  notes: string | null;
  createdAt: string;
}

interface SubmissionHistoryProps {
  problemId: string;
  submissions: SubmissionItem[];
}

export function SubmissionHistory({ problemId, submissions }: SubmissionHistoryProps) {
  const [expanded, setExpanded] = useUrlValue("submissions", "latest");
  const [fullHistory, setFullHistory] = useState<SubmissionItem[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const recentIds = new Set(submissions.map(({ id }) => id));
  const displayed = fullHistory
    ? [...submissions, ...fullHistory.filter(({ id }) => !recentIds.has(id))]
    : submissions;
  const expandedIds = new Set(expanded === "latest" ? (submissions[0] ? [submissions[0].id] : []) : expanded.split(","));

  async function loadFullHistory() {
    setIsLoading(true);
    setLoadError(false);
    try {
      const response = await fetch(`/api/problems/${encodeURIComponent(problemId)}/submissions`);
      if (!response.ok) throw new Error("History request failed");
      setFullHistory(await response.json());
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }

  function toggleExpand(id: string) {
    if (expandedIds.has(id)) expandedIds.delete(id);
    else expandedIds.add(id);
    setExpanded([...expandedIds].join(",") || "none");
  }

  if (submissions.length === 0) {
    return (
      <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
        <CardContent className="flex flex-col items-center justify-center py-6 text-center p-0">
          <Code2 className="mb-2 h-7 w-7 text-secondary" />
          <p className="text-xs font-semibold text-secondary">
            No code submissions recorded yet.
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Use the Code Workspace to submit and track your solutions.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
      <CardHeader className="pb-2.5 p-0">
        <CardTitle className="text-sm font-bold text-foreground">
          Submission History ({displayed.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="virtual-list space-y-2.5 p-0 pt-2">
        {displayed.map((sub, index) => {
          const isExpanded = expandedIds.has(sub.id);
          return (
            <div
              key={sub.id}
              className="rounded-lg border border-border/60 bg-tint/40 transition-colors hover:bg-tint/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
                  <Badge translate="no" variant="outline" className="font-mono text-xs uppercase rounded-md bg-card border-border/70">
                    {sub.language}
                  </Badge>
                  {index === 0 && (
                    <Badge variant="solved" className="text-xs font-semibold">
                      Latest
                    </Badge>
                  )}
                  {sub.runtime && (
                    <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-secondary font-medium">
                      <Clock className="h-3 w-3" />
                      {sub.runtime}
                    </span>
                  )}
                  {sub.memory && (
                    <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-secondary font-medium">
                      <Cpu className="h-3 w-3" />
                      {sub.memory}
                    </span>
                  )}
                </div>

                <div className="flex min-w-0 flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
                  <span className="text-xs font-mono tabular-nums text-secondary">
                    {formatDate(sub.createdAt)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleExpand(sub.id)}
                    aria-label={`${isExpanded ? "Collapse" : "Expand"} Submission ${index + 1}`}
                    aria-expanded={isExpanded}
                    aria-controls={`submission-${sub.id}`}
                    className="rounded-md h-7 w-7 p-0 text-secondary hover:text-foreground"
                  >
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>

              {isExpanded && (
                <div id={`submission-${sub.id}`} className="border-t border-border/50 p-2 sm:p-3">
                  <CodeViewer
                    label={`Submission ${index + 1} Code`}
                    code={sub.code}
                    language={sub.language}
                    runtime={sub.runtime}
                    memory={sub.memory}
                    notes={sub.notes}
                  />
                </div>
              )}
            </div>
          );
        })}
        {submissions.length >= 10 && !fullHistory && (
          <>
            {loadError && <p role="alert">Could not load older submissions. Try again.</p>}
            <Button type="button" variant="outline" disabled={isLoading} onClick={loadFullHistory}>
              {isLoading ? <><Loader2 aria-hidden="true" className="size-4 animate-spin" /> Loading history…</> : "Load Full Submission History"}
            </Button>
          </>
        )}
        {fullHistory && (
          <p role="status" className="text-sm text-muted-foreground">
            {displayed.length > submissions.length ? "Full submission history loaded." : "You’re viewing all submissions."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
