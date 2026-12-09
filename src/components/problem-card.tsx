// =============================================================================
// Problem Card — used in the problem list
// =============================================================================

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";
import { Calendar, MessageSquare, ChevronRight, Check, ExternalLink } from "lucide-react";
import { getProblemLeetCodeUrl } from "@/lib/leetcode/url";

interface ProblemCardProps {
  problem: {
    id: string;
    shortCode: string;
    title: string;
    difficulty: string;
    status: string;
    source: string;
    createdAt: string;
    titleSlug?: string | null;
    url?: string | null;
    timeComplexity?: string | null;
    topics: { topic: { name: string } }[];
    _count?: { submissions: number };
  };
}

export function ProblemCard({ problem }: ProblemCardProps) {
  const leetcodeUrl = getProblemLeetCodeUrl(problem);

  const getDifficultyBadge = (diff: string) => {
    switch (diff) {
      case "EASY":
        return "bg-badge-easy-bg text-badge-easy-text border-transparent";
      case "MEDIUM":
        return "bg-badge-medium-bg text-badge-medium-text border-transparent";
      case "HARD":
        return "bg-badge-hard-bg text-badge-hard-text border-transparent";
      default:
        return "bg-tint text-text-secondary border-transparent";
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "SOLVED":
        return "bg-badge-solved-bg text-badge-solved-text border-transparent";
      case "REVISIT":
        return "bg-pill-streak-bg text-pill-streak-text border-transparent";
      default:
        return "bg-tint text-text-secondary border-transparent";
    }
  };

  return (
    <div className="relative h-full group">
      <Card className="h-full rounded-xl bg-card p-4 border border-border/70 transition-colors duration-150 motion-reduce:transition-none group-hover:border-primary/50 flex flex-col justify-between pointer-events-none">
        <div>
          <CardHeader className="p-0 pb-2.5">
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="min-w-0 break-words text-sm font-bold text-foreground group-hover:text-primary transition-colors duration-150 pointer-events-auto">
                <Link href={`/problems/${problem.id}`} className="after:absolute after:inset-0 after:rounded-xl after:content-['']">
                  {problem.title}
                </Link>
              </CardTitle>

              <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
                {/* Open on LeetCode external icon button (sibling to card link) */}
                {leetcodeUrl && (
                  <a
                    href={leetcodeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${problem.title} on LeetCode`}
                    title="Open on LeetCode"
                    className="relative z-10 flex h-6 w-6 items-center justify-center rounded-md bg-tint/80 text-secondary hover:text-foreground hover:bg-tint transition-colors border border-border/40"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}

                <Badge
                  variant="outline"
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full shrink-0 ${getDifficultyBadge(
                    problem.difficulty
                  )}`}
                >
                  {problem.difficulty}
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant="secondary"
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${getStatusBadge(
                  problem.status
                )}`}
              >
                {problem.status === "SOLVED" && <Check className="h-3 w-3 stroke-[2.5]" />}
                {problem.status === "UNSOLVED" ? "Unsolved" : problem.status}
              </Badge>

              {problem.source === "LEETCODE" && (
                <Badge
                  variant="outline"
                  translate="no"
                  className="bg-tint/70 text-text-secondary border-border/40 text-xs px-2 py-0.5 rounded-md font-medium"
                >
                  LeetCode
                </Badge>
              )}

              {problem.timeComplexity && (
                <Badge
                  variant="outline"
                  translate="no"
                  className="max-w-full whitespace-normal [overflow-wrap:anywhere] font-mono text-xs tabular-nums bg-tint/60 text-text-secondary border-border/40 px-2 py-0.5 rounded-md"
                >
                  {problem.timeComplexity}
                </Badge>
              )}

              {problem.topics.slice(0, 3).map(({ topic }) => (
                <Badge
                  key={topic.name}
                  variant="outline"
                  className="max-w-full whitespace-normal [overflow-wrap:anywhere] bg-tint/60 text-text-secondary border-border/40 text-xs px-2 py-0.5 rounded-md font-medium"
                >
                  {topic.name}
                </Badge>
              ))}

              {problem.topics.length > 3 && (
                <Badge
                  variant="outline"
                  className="bg-tint/60 text-text-secondary border-border/40 text-xs px-1.5 py-0.5 rounded-md font-medium tabular-nums"
                >
                  +{problem.topics.length - 3}
                </Badge>
              )}
            </div>
          </CardContent>
        </div>

        <div className="mt-3.5 pt-2.5 border-t border-border/40 flex items-center justify-between text-xs text-text-muted">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
              <Calendar className="h-3.5 w-3.5" />
              {formatDate(problem.createdAt)}
            </span>
            {problem._count && problem._count.submissions > 0 && (
              <span className="flex items-center gap-1 text-xs tabular-nums">
                <MessageSquare className="h-3 w-3" />
                {problem._count.submissions}
              </span>
            )}
          </div>
          <ChevronRight className="h-4 w-4 text-text-muted group-hover:text-primary group-hover:translate-x-0.5 transition-transform duration-150 motion-reduce:transition-none" />
        </div>
      </Card>
    </div>
  );
}
