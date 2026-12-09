"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  onAdded: (added: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"tracker" | "link">("tracker");
  const [search, setSearch] = useState("");
  const [url, setUrl] = useState("");
  const [selected, setSelected] = useState("");
  const [choices, setChoices] = useState<TrackerProblem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [retry, setRetry] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");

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
      setSelected("");
      setPage(1);
      setLoadError("");
      setSaveError("");
      setIsLoading(true);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    if (mode === "tracker" && !selected) {
      setSaveError("Choose a problem from the list.");
      document.getElementById("group-problem-search")?.focus();
      return;
    }
    setSaveError("");
    setIsSaving(true);
    try {
      const input = mode === "tracker" ? { problemId: selected } : { url: url.trim() };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not add the problem. Try again.");
      setOpen(false);
      onAdded(result.added);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not add the problem. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button"><Plus aria-hidden="true" className="size-4" /> Add Problem</Button>
      </DialogTrigger>
      <DialogContent size="sm" showCloseButton={!isSaving}>
        <DialogHeader>
          <DialogTitle>Add a Shared Problem</DialogTitle>
          <DialogDescription>Choose a problem from your tracker or paste a LeetCode link.</DialogDescription>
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
                      setSelected("");
                      setPage(1);
                      setIsLoading(true);
                      setSaveError("");
                    }}
                    onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
                  />
                </div>
                {isLoading ? (
                  <p role="status" className="text-muted-foreground">Loading your problems…</p>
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
                          type="radio"
                          name="tracker-problem"
                          className="shrink-0 accent-primary"
                          checked={selected === problem.id}
                          value={problem.id}
                          onChange={() => { setSelected(problem.id); setSaveError(""); }}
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
                    <Button type="button" size="sm" variant="outline" disabled={page === 1 || isSaving} onClick={() => { setPage((value) => value - 1); setSelected(""); setIsLoading(true); }}>Previous</Button>
                    <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
                    <Button type="button" size="sm" variant="outline" disabled={page >= totalPages || isSaving} onClick={() => { setPage((value) => value + 1); setSelected(""); setIsLoading(true); }}>Next</Button>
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
            {saveError && <p id="group-add-problem-error" role="alert" className="text-destructive">{saveError}</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={isSaving} />}>Cancel</DialogClose>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
              {isSaving ? "Adding Problem…" : "Add Problem"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
