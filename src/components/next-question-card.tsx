// =============================================================================
// Next Question Recommender Widget with Explainability
// =============================================================================

"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SolveButton } from "@/components/solve-button";
import { RotateCcw, Map } from "lucide-react";

interface NextQuestionData {
  problem: {
    id: string;
    title: string;
    difficulty: "EASY" | "MEDIUM" | "HARD";
    topicTags: string[];
    summary: string;
    source: "CATALOG" | "USER_PROBLEM";
    url?: string | null;
    isRevisit?: boolean;
  };
  reason: string;
  retrievedContext: {
    recommendationType:
      | "REVISIT"
      | "ROADMAP_PROGRESSION"
      | "WEAK_TOPIC"
      | "COLD_START";
    topicsCovered: string[];
    userSolvedCount: number;
    currentRoadmapWeek?: number;
  };
}

export function NextQuestionCard() {
  const [data, setData] = useState<NextQuestionData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();
    async function load() {
      setIsLoading(true);
      setLoadError(false);
      try {
        const res = await fetch("/api/recommendations/next", { signal: controller.signal });
        if (!res.ok && res.status !== 404) throw new Error("Request failed");
        if (res.ok && !ignore) {
          const json = await res.json();
          setData(json);
        }
      } catch {
        if (!ignore) setLoadError(true);
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [retry]);

  if (loadError && !isLoading) {
    return <div className="space-y-2 rounded-lg border bg-card p-3 text-xs"><p role="alert">Recommendation could not be loaded.</p><button className="rounded-sm font-semibold text-primary underline hover:text-foreground" type="button" onClick={() => setRetry((attempt) => attempt + 1)}>Retry Loading Recommendation</button></div>;
  }

  if (isLoading) {
    return (
      <Card className="rounded-xl border border-border/70 bg-card p-5 motion-safe:animate-pulse" role="status">
        <span className="sr-only">Loading recommendation…</span>
        <div className="h-9 w-1/3 rounded-lg bg-tint mb-3" />
        <div className="h-20 w-full rounded-lg bg-tint" />
      </Card>
    );
  }

  if (!data) return null;

  const type = data.retrievedContext.recommendationType;

  return (
    <Card className="rounded-xl border border-border/70 bg-card">
      <CardHeader className="pb-2.5 pt-4 sm:pt-5 px-4 sm:px-5">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-bold text-foreground">Recommended Next</CardTitle>
          {type === "REVISIT" && (
            <Badge variant="streak" className="gap-1 text-xs font-semibold">
              <RotateCcw className="h-3 w-3" />
              Revisit Weak Pattern
            </Badge>
          )}
          {type === "ROADMAP_PROGRESSION" && (
            <Badge variant="secondary" className="gap-1 text-xs font-semibold">
              <Map className="h-3 w-3 text-secondary" />
              {data.retrievedContext.currentRoadmapWeek ? `Roadmap Week ${data.retrievedContext.currentRoadmapWeek}` : "Roadmap Practice"}
            </Badge>
          )}
          {type === "WEAK_TOPIC" && (
            <Badge variant="secondary" className="text-xs font-semibold">
              Topic Gap
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pb-4 sm:pb-5 px-4 sm:px-5">
        <div>
          <h3 className="text-base font-bold text-foreground">
            {data.problem.title}
          </h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge
              variant={
                data.problem.difficulty.toLowerCase() === "easy"
                  ? "easy"
                  : data.problem.difficulty.toLowerCase() === "medium"
                  ? "medium"
                  : "hard"
              }
              className="text-xs px-2 py-0.5 font-semibold"
            >
              {data.problem.difficulty}
            </Badge>
            {data.problem.topicTags.slice(0, 3).map((tag) => (
              <Badge
                key={tag}
                variant="outline"
                className="text-xs px-2 py-0.5 font-medium rounded-md border-border/70 bg-tint/50 text-secondary"
              >
                {tag}
              </Badge>
            ))}
          </div>
        </div>

        <p className="text-xs text-secondary line-clamp-2 leading-relaxed">
          {data.problem.summary}
        </p>

        {/* Explainability Callout */}
        <div className="rounded-lg bg-tint/60 border border-border/50 p-3 text-xs text-secondary">
          <div className="font-semibold text-foreground text-xs mb-1">
            Why this problem?
          </div>
          <p className="leading-relaxed">{data.reason}</p>
        </div>

        <div className="pt-1">
          <SolveButton
            url={data.problem.url}
            label="Practice on LeetCode"
            size="sm"
            variant="secondary"
            className="w-full"
          />
        </div>
      </CardContent>
    </Card>
  );
}
