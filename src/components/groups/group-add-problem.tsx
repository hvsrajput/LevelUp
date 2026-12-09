"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingSkeleton, Skeleton } from "@/components/ui/skeleton";
import { MAX_GROUP_PROBLEMS_PER_BATCH, type GroupShareResult } from "@/lib/groups/bulk-sharing";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type TrackerProblem = { id: string; title: string; difficulty: string };
const trackerPageSize = 12;

export function GroupAddProblem({ endpoint, onAdded }: {
  endpoint: string;
  onAdded: (message: string, added: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"tracker" | "link">("tracker");
  const [search, setSearch] = useState("");
  const [url, setUrl] = useState("");
  const [selected, setSelected] = useState(() => new Map<string, string>());
  const [choices, setChoices] = useState<TrackerProblem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [retry, setRetry] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [failures, setFailures] = useState<Array<{ title: string; reason: string }>>([]);

  useEffect(() => {
    if (!open || mode !== "tracker") return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setLoadError("");
      const params = new URLSearchParams({
        limit: String(trackerPageSize),
        page: String(page),
        sortBy: "title",
        sortOrder: "asc",
      });
      if (search.trim()) params.set("search", search.trim());
      try {
        const result = await fetch(`/api/problems?${params}`, { signal: controller.signal });
        if (!result.ok) throw new Error("Could not load your problems.");
        const { data, pagination } = await result.json();
        if (controller.signal.aborted) return;
        setChoices(data);
        setTotalPages(pagination.totalPages);
      } catch {
        if (!controller.signal.aborted) setLoadError("Could not load your problems.");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, search ? 200 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, mode, page, search, retry]);

  function changeOpen(next: boolean) {
    if (isSaving) return;
    setOpen(next);
    if (next) {
      setMode("tracker");
      setSearch("");
      setUrl("");
      setSelected(new Map());
      setPage(1);
      setLoadError("");
      setSaveError("");
      setFailures([]);
      setIsLoading(true);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    if (mode === "tracker" && selected.size === 0) {
      setSaveError("Choose at least one problem from the list.");
      document.getElementById("group-problem-search")?.focus();
      return;
    }
    setSaveError("");
    setFailures([]);
    setIsSaving(true);
    try {
      const input = mode === "tracker" ? { problemIds: [...selected.keys()] } : { url: url.trim() };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not add the problem. Try again.");
      if (mode === "link") {
        setOpen(false);
        onAdded(result.added ? "Problem added to the group." : "This problem is already shared in the group.", result.added);
        return;
      }
      const results: GroupShareResult[] = result.results;
      const failed = results.filter((entry) => entry.status === "failed");
      const added = results.filter((entry) => entry.status === "added").length;
      const alreadyShared = results.length - failed.length - added;
      const summary = [
        added ? `${added} added` : "",
        alreadyShared ? `${alreadyShared} already shared` : "",
        failed.length ? `${failed.length} could not be added` : "",
      ].filter(Boolean).join(", ") + ".";
      if (failed.length > 0) {
        setSelected(new Map(failed.map(({ problemId }) => [problemId, selected.get(problemId) ?? "Selected problem"])));
        setFailures(failed.map(({ problemId, reason }) => ({ title: selected.get(problemId) ?? "Selected problem", reason })));
        setSaveError(summary + " Retry the remaining selections.");
      } else {
        setOpen(false);
      }
      onAdded(summary, added > 0);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not add the problem. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  function toggleProblem(problem: TrackerProblem, checked: boolean) {
    setSelected((current) => {
      if (checked && current.size >= MAX_GROUP_PROBLEMS_PER_BATCH) return current;
      const next = new Map(current);
      if (checked) next.set(problem.id, problem.title);
      else next.delete(problem.id);
      return next;
    });
    setSaveError("");
    setFailures([]);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button"><Plus aria-hidden="true" className="size-4" /> Add Problems</Button>
      </DialogTrigger>
      <DialogContent size="sm" showCloseButton={!isSaving}>
        <DialogHeader>
          <DialogTitle>Add Shared Problems</DialogTitle>
          <DialogDescription>Choose problems from your tracker or paste a LeetCode link.</DialogDescription>
        </DialogHeader>
        <form className="flex min-h-0 flex-col" onSubmit={submit}>
          <DialogBody className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Problem Source">
              <Button type="button" size="sm" variant={mode === "tracker" ? "default" : "outline"} aria-pressed={mode === "tracker"} disabled={isSaving} onClick={() => { setMode("tracker"); setSaveError(""); }}>
                My Problems
              </Button>
              <Button type="button" size="sm" variant={mode === "link" ? "default" : "outline"} aria-pressed={mode === "link"} disabled={isSaving} onClick={() => { setMode("link"); setSaveError(""); }}>
                <span translate="no">LeetCode</span> Link
              </Button>
            </div>
            {mode === "tracker" ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="group-problem-search">Search My Problems</Label>
                  <Input
                    id="group-problem-search"
                    name="search"
                    value={search}
                    autoComplete="off"
                    maxLength={200}
                    aria-describedby={saveError ? "group-add-problem-error" : undefined}
                    disabled={isSaving}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                      setIsLoading(true);
                      setSaveError("");
                    }}
                    onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p role="status" className="text-sm text-muted-foreground">
                    {selected.size} of {MAX_GROUP_PROBLEMS_PER_BATCH} selected
                  </p>
                  {selected.size > 0 && (
                    <Button type="button" size="sm" variant="ghost" disabled={isSaving} onClick={() => {
                      setSelected(new Map());
                      setSaveError("");
                      setFailures([]);
                    }}>Clear Selection</Button>
                  )}
                </div>
                {isLoading ? (
                  <LoadingSkeleton label="Loading your problems…" className="divide-y divide-border rounded-lg border">
                    {Array.from({ length: 4 }, (_, index) => (
                      <div key={index} className="flex items-center gap-3 p-3">
                        <Skeleton className="size-4 shrink-0" />
                        <Skeleton className="h-4 w-2/5" />
                        <Skeleton className="ml-auto h-3 w-12 shrink-0" />
                      </div>
                    ))}
                  </LoadingSkeleton>
                ) : loadError ? (
                  <div className="space-y-2">
                    <p role="alert" className="text-destructive">{loadError}</p>
                    <Button type="button" variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)}>Retry</Button>
                  </div>
                ) : choices.length ? (
                  <fieldset className="divide-y divide-border rounded-lg border" disabled={isSaving}>
                    <legend className="sr-only">Matching Problems</legend>
                    {choices.map((problem) => (
                      <label key={problem.id} className="flex cursor-pointer items-center gap-2 p-3 hover:bg-tint">
                        <input
                          type="checkbox"
                          name="tracker-problem"
                          className="shrink-0 accent-primary"
                          checked={selected.has(problem.id)}
                          disabled={!selected.has(problem.id) && selected.size >= MAX_GROUP_PROBLEMS_PER_BATCH}
                          value={problem.id}
                          onChange={(event) => toggleProblem(problem, event.target.checked)}
                        />
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{problem.title}</span>
                        <span className="text-xs text-muted-foreground capitalize">{problem.difficulty.toLowerCase()}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : (
                  <p role="status" className="text-muted-foreground">
                    {search.trim() ? "No problems match your search." : "Your tracker has no problems yet."}
                  </p>
                )}
                {!isLoading && !loadError && totalPages > 1 && (
                  <nav aria-label="My Problems Pages" className="flex flex-wrap items-center justify-between gap-2">
                    <Button type="button" size="sm" variant="outline" disabled={page === 1 || isSaving} onClick={() => { setPage((value) => value - 1); setIsLoading(true); }}>Previous</Button>
                    <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
                    <Button type="button" size="sm" variant="outline" disabled={page >= totalPages || isSaving} onClick={() => { setPage((value) => value + 1); setIsLoading(true); }}>Next</Button>
                  </nav>
                )}
              </>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="group-problem-url"><span translate="no">LeetCode</span> Problem URL</Label>
                <Input
                  id="group-problem-url"
                  type="url"
                  name="url"
                  value={url}
                  onChange={(event) => { setUrl(event.target.value); setSaveError(""); }}
                  autoComplete="off"
                  placeholder="https://leetcode.com/problems/two-sum/…"
                  maxLength={2048}
                  required
                  disabled={isSaving}
                  aria-invalid={Boolean(saveError)}
                  aria-describedby={saveError ? "group-add-problem-error" : undefined}
                />
              </div>
            )}
            {saveError && (
              <div id="group-add-problem-error" role="alert" className="space-y-2 text-destructive">
                <p>{saveError}</p>
                {failures.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5 [overflow-wrap:anywhere]">
                    {failures.map(({ title, reason }, index) => <li key={index}><strong>{title}</strong> — {reason}</li>)}
                  </ul>
                )}
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={isSaving} />}>Cancel</DialogClose>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {isSaving ? "Adding…" : mode === "tracker" ? "Add Problems" : "Add Problem"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
