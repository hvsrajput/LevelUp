// =============================================================================
// Problem list page — shows user's problems with comprehensive search & filtering
// =============================================================================

"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ProblemCard } from "@/components/problem-card";
import { ProblemCardGridSkeleton, ProblemsPageSkeleton } from "@/components/loading-skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { DailyQuestionCard } from "@/components/daily-question-card";
import { NextQuestionCard } from "@/components/next-question-card";
import { ProgressSnapshotCard } from "@/components/progress-snapshot-card";
import { LeetCodeSyncModal } from "@/components/leetcode/leetcode-sync-modal";
import { LeetCodeImportDialog } from "@/components/leetcode/leetcode-import-dialog";
import {
  Plus,
  Search,
  X,
  FilterX,
  SlidersHorizontal,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Problem {
  id: string;
  shortCode: string;
  title: string;
  difficulty: string;
  status: string;
  source: string;
  createdAt: string;
  timeComplexity?: string | null;
  spaceComplexity?: string | null;
  topics: { topic: { name: string } }[];
  _count?: { submissions: number };
}

interface TopicOption {
  id: string;
  name: string;
  slug: string;
  count: number;
}

interface PaginatedResponse {
  data: Problem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// ---------------------------------------------------------------------------
// Main Content Component
// ---------------------------------------------------------------------------

function ProblemsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();

  const search = searchParams.get("search") || "";
  const difficulty = searchParams.get("difficulty") || "all";
  const status = searchParams.get("status") || "all";
  const topic = searchParams.get("topic") || "all";
  const timeframe = searchParams.get("timeframe") || "all";
  const sortBy = searchParams.get("sortBy") || "createdAt";
  const sortOrder = searchParams.get("sortOrder") || "desc";
  const sortOption = sortBy.includes("_") ? sortBy : `${sortBy}_${sortOrder}`;
  const requestedPage = Number(searchParams.get("page"));
  const page = Number.isSafeInteger(requestedPage) ? Math.max(1, requestedPage) : 1;
  const filterKey = JSON.stringify([search, difficulty, status, topic, page, sortOption, timeframe]);

  const [draftSearch, setDraftSearch] = useState({ value: search, from: search });
  const searchInput = draftSearch.from === search ? draftSearch.value : search;
  const setSearchInput = (value: string) => setDraftSearch({ value, from: search });
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [result, setResult] = useState<{ key: string; data: PaginatedResponse }>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<{ key: string; message: string }>();
  const [refreshKey, setRefreshKey] = useState(0);
  const current = result?.key === filterKey ? result.data : undefined;
  const loadError = error?.key === filterKey ? error.message : "";
  const pagination = current?.pagination ?? { page, limit: 20, total: 0, totalPages: 0 };

  function filterHref(values: Record<string, string | null>, requested = 1) {
    const next = new URLSearchParams(queryString);
    for (const [name, value] of Object.entries(values)) {
      if (value && value !== "all") next.set(name, value);
      else next.delete(name);
    }
    if (requested > 1) next.set("page", String(requested));
    else next.delete("page");
    return next.size ? `/problems?${next.toString()}` : "/problems";
  }

  function setFilter(name: string, value: string) {
    router.push(filterHref({ [name]: value }), { scroll: false });
  }

  function resetFilters() {
    setDraftSearch({ value: "", from: "" });
    router.push("/problems", { scroll: false });
  }

  useEffect(() => {
    if (searchInput === search) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(queryString);
      if (searchInput.trim()) next.set("search", searchInput.trim());
      else next.delete("search");
      next.delete("page");
      router.replace(next.size ? `/problems?${next}` : "/problems", { scroll: false });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, search, queryString, router]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/topics", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : []))
      .then((data: TopicOption[]) => {
        if (Array.isArray(data) && !controller.signal.aborted) setTopics(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams();
    if (search) query.set("search", search);
    if (difficulty !== "all") query.set("difficulty", difficulty);
    if (status !== "all") query.set("status", status);
    if (topic !== "all") query.set("topic", topic);
    query.set("page", String(page));
    query.set("limit", "20");
    const ranges: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };
    const range = ranges[timeframe];
    if (range) query.set("from", new Date(Date.now() - range * 86400000).toISOString());
    const [field, order] = sortOption.split("_");
    query.set("sortBy", field);
    query.set("sortOrder", order);

    async function load() {
      setIsLoading(true);
      setError(undefined);
      try {
        const res = await fetch(`/api/problems?${query}`, { signal: controller.signal });
        if (!res.ok) throw new Error("Problems could not be loaded. Try again.");
        const data: PaginatedResponse = await res.json();
        if (controller.signal.aborted) return;
        setResult({ key: filterKey, data });
      } catch {
        if (!controller.signal.aborted) {
          setError({ key: filterKey, message: "Problems could not be loaded. Try again." });
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [search, difficulty, status, topic, page, sortOption, timeframe, filterKey, refreshKey]);

  const hasActiveFilters = search !== "" || difficulty !== "all" || status !== "all" ||
    timeframe !== "all" || topic !== "all" || sortOption !== "createdAt_desc";

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">My Problems</h1>
          {current ? (
            <p className="mt-0.5 text-xs font-medium text-secondary">
              <span className="tabular-nums">{pagination.total}</span> problem{pagination.total !== 1 ? "s" : ""} tracked
            </p>
          ) : !loadError && <Skeleton className="mt-1 h-3 w-24" />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <LeetCodeImportDialog onImportComplete={() => setRefreshKey((k) => k + 1)} />
          <LeetCodeSyncModal onSyncComplete={() => setRefreshKey((k) => k + 1)} />
          <Button asChild className="rounded-lg h-9">
            <Link href="/problems/new">
              <Plus className="mr-1.5 h-4 w-4" /> Add Problem
            </Link>
          </Button>
        </div>
      </div>

      {/* Progress Snapshot & Streak */}
      <div className="mb-5">
        <ProgressSnapshotCard />
      </div>

      {/* RAG-Powered Learning Widgets: Daily Challenge & Recommended Next */}
      <div className="mb-6 grid gap-3.5 md:grid-cols-2">
        <DailyQuestionCard />
        <NextQuestionCard />
      </div>

      {/* Filter Bar */}
      <div className="mb-5 space-y-3 rounded-xl border border-border/70 bg-card p-3.5 sm:p-4">
        {/* Search Row */}
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-secondary" />
            <Input
              name="search-problems"
              autoComplete="off"
              aria-label="Search Problems"
              type="search"
              className="pl-8.5 pr-8 text-xs bg-tint/60 border border-border/70 rounded-lg h-9"
              placeholder="Search title, description, notes…"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear Search"
                onClick={() => { setSearchInput(""); setFilter("search", ""); }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Sort Dropdown */}
            <Select
              value={sortOption}
              onValueChange={(v) => { if (v) { const [sortBy, sortOrder] = v.split("_"); router.push(filterHref({ sortBy, sortOrder }), { scroll: false }); } }}
              >
              <SelectTrigger aria-label="Sort Problems" className="w-[160px] text-xs h-9 bg-tint/60 border border-border/70 rounded-lg">
                <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5 text-secondary" />
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="createdAt_desc">Newest Added</SelectItem>
                <SelectItem value="createdAt_asc">Oldest Added</SelectItem>
                <SelectItem value="solvedAt_desc">Recently Solved</SelectItem>
                <SelectItem value="difficulty_asc">Difficulty</SelectItem>
                <SelectItem value="title_asc">Title (A-Z)</SelectItem>
              </SelectContent>
            </Select>

            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
                className="text-xs text-secondary hover:text-foreground rounded-lg h-9"
              >
                <FilterX className="mr-1.5 h-3.5 w-3.5" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Filter Pills / Dropdowns Row */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {/* Difficulty */}
          <Select
            value={difficulty}
            onValueChange={(v) => { if (v) { setFilter("difficulty", v); } }}
              >
              <SelectTrigger aria-label="Difficulty" className="text-xs h-9 bg-tint/60 border border-border/70 rounded-lg">
              <span className="text-secondary mr-1">Diff:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Difficulties</SelectItem>
              <SelectItem value="EASY">Easy</SelectItem>
              <SelectItem value="MEDIUM">Medium</SelectItem>
              <SelectItem value="HARD">Hard</SelectItem>
            </SelectContent>
          </Select>

          {/* Status */}
          <Select
            value={status}
            onValueChange={(v) => { if (v) { setFilter("status", v); } }}
              >
              <SelectTrigger aria-label="Status" className="text-xs h-9 bg-tint/60 border border-border/70 rounded-lg">
              <span className="text-secondary mr-1">Status:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="UNSOLVED">Unsolved</SelectItem>
              <SelectItem value="ATTEMPTED">Attempted</SelectItem>
              <SelectItem value="SOLVED">Solved</SelectItem>
              <SelectItem value="REVISIT">Revisit</SelectItem>
            </SelectContent>
          </Select>

          {/* Topic */}
          <Select
            value={topic}
            onValueChange={(v) => { if (v) { setFilter("topic", v); } }}
              >
              <SelectTrigger aria-label="Topic" className="text-xs h-9 bg-tint/60 border border-border/70 rounded-lg">
              <span className="text-secondary mr-1">Topic:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="virtual-list">
              <SelectItem value="all">All Topics</SelectItem>
              {topics.map((t) => (
                <SelectItem key={t.id} value={t.slug}>
                  {t.name} ({t.count})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Date Timeframe */}
          <Select
            value={timeframe}
            onValueChange={(v) => { if (v) { setFilter("timeframe", v); } }}
              >
              <SelectTrigger aria-label="Date Range" className="text-xs h-9 bg-tint/60 border border-border/70 rounded-lg">
              <span className="text-secondary mr-1">Date:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Time</SelectItem>
              <SelectItem value="7d">Past 7 Days</SelectItem>
              <SelectItem value="30d">Past 30 Days</SelectItem>
              <SelectItem value="90d">Past 90 Days</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Active Filter Badges */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/40 mt-2.5">
            <span className="text-xs font-semibold text-secondary">Active:</span>
            {search && (
              <Badge variant="secondary" className="gap-1 text-xs rounded-full py-0.5 px-2.5">
                <span className="min-w-0 truncate" title={search}>Search: &ldquo;{search}&rdquo;</span>
                <button type="button" aria-label="Remove search filter" onClick={() => { setSearchInput(""); setFilter("search", ""); }} className="shrink-0 rounded-sm text-secondary hover:text-foreground"><X className="h-3 w-3" /></button>
              </Badge>
            )}
            {difficulty !== "all" && (
              <Badge variant="secondary" className="gap-1 text-xs rounded-full py-0.5 px-2.5">
                {difficulty}
                <button type="button" aria-label="Remove difficulty filter" onClick={() => { setFilter("difficulty", "all"); }} className="shrink-0 rounded-sm text-secondary hover:text-foreground"><X className="h-3 w-3" /></button>
              </Badge>
            )}
            {status !== "all" && (
              <Badge variant="secondary" className="gap-1 text-xs rounded-full py-0.5 px-2.5">
                {status === "UNSOLVED" ? "Unsolved" : status}
                <button type="button" aria-label="Remove status filter" onClick={() => { setFilter("status", "all"); }} className="shrink-0 rounded-sm text-secondary hover:text-foreground"><X className="h-3 w-3" /></button>
              </Badge>
            )}
            {topic !== "all" && (
              <Badge variant="secondary" className="gap-1 text-xs rounded-full py-0.5 px-2.5">
                Topic: {topics.find((t) => t.slug === topic)?.name || topic}
                <button type="button" aria-label="Remove topic filter" onClick={() => { setFilter("topic", "all"); }} className="shrink-0 rounded-sm text-secondary hover:text-foreground"><X className="h-3 w-3" /></button>
              </Badge>
            )}
            {timeframe !== "all" && (
              <Badge variant="secondary" className="gap-1 text-xs rounded-full py-0.5 px-2.5">
                Time: {timeframe}
                <button type="button" aria-label="Remove timeframe filter" onClick={() => { setFilter("timeframe", "all"); }} className="shrink-0 rounded-sm text-secondary hover:text-foreground"><X className="h-3 w-3" /></button>
              </Badge>
            )}
          </div>
        )}
      </div>

      {/* Problem List */}
      <p role="status" className="sr-only">
        {loadError ? "" : !current ? "Loading problems…" : isLoading ? "Refreshing problems…" : `${pagination.total} problems found`}
      </p>
      {loadError && (
        <div className="space-y-3 rounded-xl border bg-card p-6">
          <p role="alert">{loadError}</p>
          <Button type="button" onClick={() => setRefreshKey((key) => key + 1)}>Retry Loading Problems</Button>
        </div>
      )}
      {!current ? (
        !loadError && <ProblemCardGridSkeleton />
      ) : current.data.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-card p-10 text-center">
          <p className="mb-4 text-sm font-medium text-secondary">
            {hasActiveFilters
              ? "No problems match your search criteria."
              : "No problems yet. Start tracking your DSA practice!"}
          </p>
          {hasActiveFilters ? (
            <Button variant="outline" size="sm" onClick={resetFilters} className="rounded-lg h-8 text-xs">
              Clear All Filters
            </Button>
          ) : (
            <Button asChild className="rounded-lg h-9">
              <Link href="/problems/new">
                <Plus className="mr-1.5 h-4 w-4" /> Add Your First Problem
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {current.data.map((problem) => (
              <ProblemCard key={problem.id} problem={problem} />
            ))}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2.5">
              {pagination.page <= 1 ? (
                <Button variant="outline" size="sm" disabled>Previous Page</Button>
              ) : (
                <Button variant="outline" size="sm" asChild>
                  <Link scroll={false} href={filterHref({}, pagination.page - 1)}>Previous Page</Link>
                </Button>
              )}
              <span className="text-xs font-semibold text-secondary px-2 tabular-nums">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              {pagination.page >= pagination.totalPages ? (
                <Button variant="outline" size="sm" disabled>Next Page</Button>
              ) : (
                <Button variant="outline" size="sm" asChild>
                  <Link scroll={false} href={filterHref({}, pagination.page + 1)}>Next Page</Link>
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ProblemsPage() {
  return (
    <Suspense fallback={<ProblemsPageSkeleton />}>
      <ProblemsPageContent />
    </Suspense>
  );
}
