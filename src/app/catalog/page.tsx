// =============================================================================
// Catalog Page: Weekly Problem Challenges (Exactly 14: 4 Easy, 4 Medium, 6 Hard)
// =============================================================================

"use client";

import { useEffect, useState, Suspense, useMemo } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BookOpen,
  Search,
  Plus,
  Check,
  CheckCircle2,
  Calendar,
  Loader2,
  Info,
} from "lucide-react";
import type { WeeklyChallengeProblemView } from "@/lib/catalog/weekly-challenge";

import { useUrlValue } from "@/lib/use-url-value";

function CatalogContent() {
  const [search, setSearch] = useUrlValue("search", "");
  const [difficulty, setDifficulty] = useUrlValue("difficulty", "all", ["all", "EASY", "MEDIUM", "HARD"]);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);

  const [label, setLabel] = useState<string>("Weekly Challenges · 14 challenges");
  const [note, setNote] = useState<string | null>(null);
  const [challenges, setChallenges] = useState<WeeklyChallengeProblemView[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    let pollCount = 0;
    let timeoutId: NodeJS.Timeout | null = null;

    async function fetchCatalog(isInitial = false) {
      if (isInitial) {
        setIsLoading(true);
        setLoadError("");
      }
      try {
        const res = await fetch("/api/catalog");
        if (!res.ok) throw new Error("Catalog unavailable");
        if (res.ok && !ignore) {
          const json = await res.json();
          const items: WeeklyChallengeProblemView[] = json.problems || [];
          setChallenges(items);
          if (json.label) setLabel(json.label);
          setNote(json.note || null);

          // If incomplete (< 14 problems) and limit not reached, poll at most 3 times every 30s
          if (items.length < 14 && pollCount < 3) {
            pollCount += 1;
            timeoutId = setTimeout(() => {
              if (!ignore) {
                fetchCatalog(false);
              }
            }, 30000);
          }
        }
      } catch {
        if (!ignore) setLoadError("The catalog could not be loaded. Try again.");
      } finally {
        if (!ignore && isInitial) {
          setIsLoading(false);
        }
      }
    }

    fetchCatalog(true);

    return () => {
      ignore = true;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [retry]);

  // Filter challenges locally by search and difficulty
  const filteredChallenges = useMemo(() => {
    return challenges.filter((p) => {
      if (difficulty !== "all" && p.difficulty !== difficulty) {
        return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchesTitle = p.title.toLowerCase().includes(q);
        const matchesSummary = p.summary.toLowerCase().includes(q);
        const matchesPattern = p.patternTag?.toLowerCase().includes(q);
        const matchesTopic = p.topicTags.some((t) => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesSummary && !matchesPattern && !matchesTopic) {
          return false;
        }
      }
      return true;
    });
  }, [challenges, search, difficulty]);

  // Group filtered challenges into Easy (4), Medium (4), Hard (6)
  const grouped = useMemo(() => {
    const easy = filteredChallenges.filter((p) => p.difficulty === "EASY");
    const medium = filteredChallenges.filter((p) => p.difficulty === "MEDIUM");
    const hard = filteredChallenges.filter((p) => p.difficulty === "HARD");
    return { easy, medium, hard };
  }, [filteredChallenges]);

  return (
    <div className="container mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/50 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Curated Problem Catalog
            </h1>
            <Badge variant="secondary" className="gap-1 font-semibold text-xs">
              <BookOpen className="h-3 w-3 text-secondary" />
              Weekly Set
            </Badge>
          </div>
          <p className="mt-1.5 flex items-center gap-2 text-xs font-medium text-secondary">
            <Calendar className="h-3.5 w-3.5 text-primary" />
            <span className="font-mono text-foreground font-semibold">{label}</span>
          </p>
        </div>
      </div>

      <span role="status" className="sr-only">{note || (isLoading ? "Loading the catalog…" : `${filteredChallenges.length} challenges found`)}</span>
      {note && (
        <div className="flex items-center gap-2 rounded-lg border border-border/70 bg-tint/40 p-3 text-xs text-secondary">
          <Info className="h-4 w-4 shrink-0 text-primary" />
          <span>{note}</span>
        </div>
      )}

      {/* Filter Bar (Search + Difficulty) */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between bg-card p-3 sm:p-3.5 rounded-xl border border-border/70 shadow-xs">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary" />
          <Input
            name="search-catalog"
            autoComplete="off"
            aria-label="Search Catalog"
            type="search"
            placeholder="Filter this week's 14 problems by title or topic…"
            value={search}
            onChange={(e) => setSearch(e.target.value, true)}
            className="pl-9 text-xs bg-tint/60 border border-border/70 rounded-lg h-9"
          />
        </div>

        <div className="w-[140px]">
          <Select value={difficulty} onValueChange={(val) => val && setDifficulty(val)}>
            <SelectTrigger aria-label="Difficulty" className="h-9 bg-tint/60 border border-border/70 rounded-lg text-xs">
              <SelectValue placeholder="Difficulty" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Difficulties</SelectItem>
              <SelectItem value="EASY">Easy ({grouped.easy.length})</SelectItem>
              <SelectItem value="MEDIUM">Medium ({grouped.medium.length})</SelectItem>
              <SelectItem value="HARD">Hard ({grouped.hard.length})</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading ? (
        <div className="space-y-6">
          {[1, 2, 3].map((section) => (
            <div key={section} className="space-y-3">
              <div className="h-5 w-40 rounded-md bg-tint motion-safe:animate-pulse" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3, 4].map((i) => (
                  <Card key={i} className="rounded-xl border border-border/70 bg-card p-4 sm:p-5 shadow-xs motion-safe:animate-pulse">
                    <div className="h-5 w-2/3 rounded-md bg-tint mb-3" />
                    <div className="h-16 w-full rounded-lg bg-tint" />
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : loadError ? (
        <Card><p>{loadError}</p><Button onClick={() => setRetry((value) => value + 1)}>Retry Loading Catalog</Button></Card>
      ) : filteredChallenges.length === 0 ? (
        <Card className="rounded-xl border border-dashed border-border/80 bg-card/60 p-6 sm:p-8 text-left">
          <CardContent className="flex flex-col items-start space-y-1 p-0">
            <h2 className="text-base font-bold text-foreground">{challenges.length ? "No Challenges Match Your Filters" : "No Challenges Available Yet"}</h2>
            <p className="text-xs text-secondary max-w-sm">
              {challenges.length ? "Clear your search or choose another difficulty." : "Check back for this week’s challenges."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {/* Easy Challenges (4) */}
          {(difficulty === "all" || difficulty === "EASY") && grouped.easy.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 border-b border-border/40 pb-2">
                <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-500 border border-emerald-500/20">
                  Easy
                </span>
                <h2 className="text-sm font-bold text-foreground">
                  Foundations ({grouped.easy.length} problems)
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {grouped.easy.map((p) => (
                  <ChallengeCard key={p.id} problem={p} />
                ))}
              </div>
            </div>
          )}

          {/* Medium Challenges (4) */}
          {(difficulty === "all" || difficulty === "MEDIUM") && grouped.medium.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 border-b border-border/40 pb-2">
                <span className="inline-flex items-center rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-500 border border-amber-500/20">
                  Medium
                </span>
                <h2 className="text-sm font-bold text-foreground">
                  Core Interview Patterns ({grouped.medium.length} problems)
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {grouped.medium.map((p) => (
                  <ChallengeCard key={p.id} problem={p} />
                ))}
              </div>
            </div>
          )}

          {/* Hard Challenges (6) */}
          {(difficulty === "all" || difficulty === "HARD") && grouped.hard.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 border-b border-border/40 pb-2">
                <span className="inline-flex items-center rounded-md bg-rose-500/10 px-2 py-0.5 text-xs font-semibold text-rose-500 border border-rose-500/20">
                  Hard
                </span>
                <h2 className="text-sm font-bold text-foreground">
                  Advanced Mastery ({grouped.hard.length} problems)
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {grouped.hard.map((p) => (
                  <ChallengeCard key={p.id} problem={p} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChallengeCard({ problem: p }: { problem: WeeklyChallengeProblemView }) {
  return (
    <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5 shadow-xs flex flex-col justify-between hover:border-border transition-colors">
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {p.leetcodeQuestionId != null && (
              <span translate="no" className="text-[11px] font-mono font-bold text-secondary mr-1.5">
                #{p.leetcodeQuestionId}
              </span>
            )}
            <h3 className="text-sm font-bold leading-snug text-foreground inline [overflow-wrap:anywhere]">
              {p.title}
            </h3>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {p.isSolved && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-500 border border-emerald-500/30">
                <CheckCircle2 className="h-3 w-3" />
                Solved
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {p.topicTags
            .filter((tag) => !tag.startsWith("#"))
            .map((tag) => (
              <Badge
                key={tag}
                variant="outline"
                className="text-[11px] px-1.5 py-0.5 rounded-md bg-tint/60 border-border/70 text-secondary font-medium"
              >
                {tag}
              </Badge>
            ))}
          {p.patternTag &&
            !p.patternTag.startsWith("#") &&
            p.patternTag !== "imported-from-leetcode" &&
            p.patternTag !== "general" && (
              <Badge
                variant="outline"
                className="text-[11px] px-1.5 py-0.5 font-mono text-secondary rounded-md bg-tint/40 border-border/70"
              >
                #{p.patternTag}
              </Badge>
            )}
        </div>

        <p className="text-xs text-secondary line-clamp-3 leading-relaxed pt-0.5">
          {p.summary}
        </p>
      </div>

      <div className="pt-3.5 border-t border-border/40 mt-3.5">
        {p.isTracked && p.trackedProblemId ? (
          <Button
            asChild
            size="sm"
            variant="secondary"
            className="w-full h-8 gap-1.5 rounded-lg font-semibold text-xs border border-border/70 hover:bg-tint"
          >
            <Link href={`/problems/${p.trackedProblemId}`}>
              <Check className="h-3.5 w-3.5 text-primary" />
              In My Problems
            </Link>
          </Button>
        ) : (
          <Button
            asChild
            size="sm"
            variant="outline"
            className="w-full h-8 gap-1.5 rounded-lg bg-card border-border/70 hover:bg-tint font-semibold text-xs"
          >
            <Link href={`/problems/new?catalogId=${encodeURIComponent(p.id || p.title)}`}>
              <Plus className="h-3.5 w-3.5" />
              Track in My Problems
            </Link>
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function CatalogPage() {
  return (
    <Suspense
      fallback={
        <div role="status" className="flex min-h-[50vh] items-center justify-center"><span className="sr-only">Loading…</span>
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <CatalogContent />
    </Suspense>
  );
}
