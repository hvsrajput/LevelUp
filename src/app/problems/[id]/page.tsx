// =============================================================================
// Problem detail page — view problem, submit code, run test cases
// =============================================================================

"use client";

import { useEffect, useState, use, Suspense } from "react";
import Link from "next/link";
import { useUrlValue } from "@/lib/use-url-value";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { CodeEditor } from "@/components/code-editor";
import { CodeViewer } from "@/components/code-viewer";
import { SubmissionHistory, type SubmissionItem } from "@/components/submission-history";
import { ExamplesViewer, type TestCaseItem } from "@/components/test-case-runner";
import { formatDate, cn } from "@/lib/utils";
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Calendar,
  CheckCircle2,
  Loader2,
  Code2,
  BookOpen,
  Lightbulb,
  ExternalLink,
} from "lucide-react";
import { getProblemLeetCodeUrl } from "@/lib/leetcode/url";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Problem {
  id: string;
  shortCode: string;
  title: string;
  description: string;
  difficulty: string;
  source: string;
  status: string;
  titleSlug?: string | null;
  url?: string | null;
  constraints: string | null;
  timeComplexity: string | null;
  spaceComplexity: string | null;
  hints: string[];
  approaches: { title: string; description: string }[];
  notes: string | null;
  solvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  topics: { topic: { id: string; name: string } }[];
  testCases: TestCaseItem[];
  submissions: SubmissionItem[];
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function ProblemDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useUrlValue("view", "workspace", ["workspace", "overview", "hints"]);
  const [actionError, setActionError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let ignore = false;
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/problems/${id}`);
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || "The problem could not be loaded. Try again or return to Problems.");
        }
        const data = await res.json();
        if (!ignore) {
          setProblem(data);
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : "Something went wrong");
        }
      } finally {
        if (!ignore) {
          setIsLoading(false);
        }
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, [id, retry]);

  async function reloadProblem() {
    try {
      const res = await fetch(`/api/problems/${id}`);
      if (res.ok) {
        const data = await res.json();
        setProblem(data);
      }
    } catch (err) {
      console.error("Failed to reload problem:", err);
    }
  }

  async function handleStatusChange(newStatus: string | null) {
    if (!newStatus || !problem) return;
    setIsUpdatingStatus(true);
    setActionError("");
    setAnnouncement("");
    try {
      const res = await fetch(`/api/problems/${problem.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Status update failed");
      {
        const updated = await res.json();
        setAnnouncement("Problem status updated.");
        setProblem((prev) => (prev ? { ...prev, status: updated.status, solvedAt: updated.solvedAt } : null));
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      setActionError("The status could not be saved. Try changing it again.");
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  async function handleDelete() {
    setIsDeleting(true);
    setActionError("");
    try {
      const res = await fetch(`/api/problems/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete");
      router.push("/problems");
      router.refresh();
    } catch {
      setIsDeleting(false);
      setActionError("The problem could not be deleted. Try again.");
    }
  }

  if (isLoading) {
    return (
      <div role="status" className="flex items-center justify-center py-24"><span className="sr-only">Loading…</span>
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !problem) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-lg text-muted-foreground" role="alert">{error || "Problem Not Found"}</h1>
        <Button variant="outline" className="mt-4 mr-3" onClick={() => setRetry((value) => value + 1)}>Retry Loading Problem</Button>
        <Button asChild className="mt-4" variant="outline">
          <Link href="/problems">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Problems
          </Link>
        </Button>
      </div>
    );
  }

  const hints = Array.isArray(problem.hints) ? problem.hints : [];
  const approaches = Array.isArray(problem.approaches) ? problem.approaches : [];
  const leetcodeUrl = getProblemLeetCodeUrl(problem);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Back button and actions */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="rounded-lg h-8 text-xs text-secondary hover:text-foreground">
          <Link href="/problems">
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Problems
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Quick Select */}
          <Select
            value={problem.status}
            onValueChange={handleStatusChange}
            disabled={isUpdatingStatus}
          >
            <SelectTrigger aria-label="Problem Status" className="w-[130px] text-xs h-8 bg-tint/60 border border-border/70 rounded-lg">
              <span className="text-secondary mr-1">Status:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="UNSOLVED">Unsolved</SelectItem>
              <SelectItem value="ATTEMPTED">Attempted</SelectItem>
              <SelectItem value="SOLVED">Solved</SelectItem>
              <SelectItem value="REVISIT">Revisit</SelectItem>
            </SelectContent>
          </Select>

          {leetcodeUrl && (
            <Button asChild variant="outline" size="sm" className="rounded-lg h-8 bg-card border-border/70 gap-1.5 font-semibold text-xs">
              <a href={leetcodeUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3 w-3" /> Open on LeetCode
              </a>
            </Button>
          )}

          <Button asChild variant="outline" size="sm" className="rounded-lg h-8 bg-card border-border/70 text-xs">
            <Link href={`/problems/${id}/edit`}>
              <Pencil className="mr-1.5 h-3 w-3" /> Edit
            </Link>
          </Button>

          <Dialog>
            <DialogTrigger asChild>
              <Button
                variant="destructive"
                size="sm"
                className="rounded-lg h-8 text-xs"
              >
                <Trash2 className="mr-1.5 h-3 w-3" /> Delete
              </Button>
            </DialogTrigger>
            <DialogContent size="sm" role="alertdialog" className="rounded-2xl">
              <DialogHeader>
                <DialogTitle>Delete Problem</DialogTitle>
              </DialogHeader>
              <DialogBody className="py-4 min-w-0">
                {actionError && <p role="alert" className="text-destructive">{actionError}</p>}
                <DialogDescription className="text-secondary">
                  Are you sure you want to delete &ldquo;{problem.title}&rdquo;?
                  This will also remove all test cases and submissions. This
                  action cannot be undone.
                </DialogDescription>
              </DialogBody>
              <DialogFooter className="gap-2 sm:gap-0">
                <DialogClose render={<Button variant="outline" disabled={isDeleting} className="rounded-lg h-8 text-xs" />}>
                  Cancel
                </DialogClose>
                <Button
                  variant="destructive"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="rounded-lg h-8 text-xs"
                >
                  {isDeleting ? (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Delete Problem
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Header Info */}
      <div role="status" className="sr-only">{announcement}</div>
      {!isDeleting && actionError && <p role="alert" className="mb-3 text-destructive">{actionError}</p>}
      <div className="mb-5 rounded-xl border border-border/70 bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
            {problem.title}
          </h1>
          <Badge
            variant={
              problem.difficulty.toLowerCase() === "easy"
                ? "easy"
                : problem.difficulty.toLowerCase() === "medium"
                ? "medium"
                : "hard"
            }
            className="text-xs px-2.5 py-0.5 font-semibold"
          >
            {problem.difficulty}
          </Badge>
          <Badge
            variant={problem.status === "SOLVED" ? "solved" : "secondary"}
            className="text-xs px-2.5 py-0.5 font-semibold"
          >
            {problem.status === "UNSOLVED" ? "Unsolved" : problem.status}
          </Badge>
          {problem.source === "LEETCODE" && (
            <Badge variant="streak" className="text-xs px-2.5 py-0.5 font-semibold">
              LeetCode
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3.5 text-xs font-medium text-secondary">
          <span className="flex items-center gap-1.5 font-mono tabular-nums text-xs">
            <Calendar className="h-3.5 w-3.5 text-secondary" />
            Added {formatDate(problem.createdAt)}
          </span>
          {problem.solvedAt && (
            <span className="flex items-center gap-1.5 font-semibold text-badge-solved-text">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Solved {formatDate(problem.solvedAt)}
            </span>
          )}
          <span className="font-mono text-xs tabular-nums text-secondary">
            ID: <span translate="no">{problem.shortCode}</span>
          </span>
          {leetcodeUrl && (
            <a
              href={leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline ml-auto"
            >
              <ExternalLink className="h-3 w-3" />
              Open on LeetCode
            </a>
          )}
        </div>

        {/* Complexity Pills */}
        {(problem.timeComplexity || problem.spaceComplexity) && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {problem.timeComplexity && (
              <Badge
                variant="secondary"
                className="font-mono text-xs tabular-nums px-2.5 py-0.5 font-medium rounded-md border border-border/50 bg-tint/60"
              >
                Time: <span translate="no">{problem.timeComplexity}</span>
              </Badge>
            )}
            {problem.spaceComplexity && (
              <Badge
                variant="secondary"
                className="font-mono text-xs tabular-nums px-2.5 py-0.5 font-medium rounded-md border border-border/50 bg-tint/60"
              >
                Space: <span translate="no">{problem.spaceComplexity}</span>
              </Badge>
            )}
          </div>
        )}

        {/* Topics */}
        {problem.topics.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {problem.topics.map(({ topic }) => (
              <Badge
                key={topic.id}
                variant="outline"
                className="text-xs rounded-md bg-tint/60 border-border/70 text-secondary font-medium px-2.5 py-0.5"
              >
                {topic.name}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* View Tabs */}
      <div className="mb-5 flex flex-wrap gap-1.5 border-b border-border/50 pb-2.5">
        <Button
          type="button"
          variant={activeTab === "workspace" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("workspace")}
          aria-pressed={activeTab === "workspace"}
          className={cn(
            "gap-1.5 text-xs rounded-lg font-semibold px-3 py-1.5 h-8",
            activeTab === "workspace" ? "bg-tint text-foreground border border-border/60" : ""
          )}
        >
          <Code2 className="h-3.5 w-3.5" />
          Solutions &amp; Code ({problem.submissions.length})
        </Button>
        <Button
          type="button"
          variant={activeTab === "overview" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("overview")}
          aria-pressed={activeTab === "overview"}
          className={cn(
            "gap-1.5 text-xs rounded-lg font-semibold px-3 py-1.5 h-8",
            activeTab === "overview" ? "bg-tint text-foreground border border-border/60" : ""
          )}
        >
          <BookOpen className="h-3.5 w-3.5" />
          Description &amp; Examples ({problem.testCases.length})
        </Button>
        <Button
          type="button"
          variant={activeTab === "hints" ? "secondary" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("hints")}
          aria-pressed={activeTab === "hints"}
          className={cn(
            "gap-1.5 text-xs rounded-lg font-semibold px-3 py-1.5 h-8",
            activeTab === "hints" ? "bg-tint text-foreground border border-border/60" : ""
          )}
        >
          <Lightbulb className="h-3.5 w-3.5" />
          Hints &amp; Approaches ({hints.length + approaches.length})
        </Button>
      </div>

      {/* Tab 1: Solutions & Code */}
        <div hidden={activeTab !== "workspace"} className={activeTab === "workspace" ? "grid grid-cols-1 gap-6 lg:grid-cols-2" : undefined}>
          {/* Left Column: Solution Recording Form */}
          <div className="min-w-0 space-y-6">
            <CodeEditor
              problemId={problem.id}
              onSubmissionCreated={reloadProblem}
            />
          </div>

          {/* Right Column: Read-Only Solution Viewer & History */}
          <div className="min-w-0 space-y-6">
            {problem.submissions.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold">Latest Solution Code</h2>
                <CodeViewer
                  label="Latest Solution Code"
                  code={problem.submissions[0].code}
                  language={problem.submissions[0].language}
                  runtime={problem.submissions[0].runtime}
                  memory={problem.submissions[0].memory}
                  notes={problem.submissions[0].notes}
                />
              </div>
            )}
            <SubmissionHistory problemId={problem.id} submissions={problem.submissions} />
          </div>
        </div>

      {/* Tab 2: Description & Examples */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {/* Description */}
            <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
              <CardHeader className="pb-2.5 p-0">
                <CardTitle className="text-sm font-bold text-foreground">Description</CardTitle>
              </CardHeader>
              <CardContent className="p-0 pt-2">
                <div className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-foreground">
                  {problem.description}
                </div>
              </CardContent>
            </Card>

            {/* Constraints */}
            {problem.constraints && (
              <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
                <CardHeader className="pb-2.5 p-0">
                  <CardTitle className="text-sm font-bold text-foreground">Constraints</CardTitle>
                </CardHeader>
                <CardContent className="p-0 pt-2">
                  <pre className="whitespace-pre-wrap font-mono text-xs tabular-nums leading-relaxed text-secondary bg-tint/60 border border-border/50 rounded-lg p-3">
                    {problem.constraints}
                  </pre>
                </CardContent>
              </Card>
            )}

            {/* Target Complexity */}
            {(problem.timeComplexity || problem.spaceComplexity) && (
              <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
                <CardHeader className="pb-2.5 p-0">
                  <CardTitle className="text-sm font-bold text-foreground">Target Complexity</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-0 pt-2">
                  {problem.timeComplexity && (
                    <div className="rounded-lg bg-tint/60 border border-border/50 p-3">
                      <span className="text-xs font-semibold text-secondary">Time Complexity</span>
                      <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-foreground">{problem.timeComplexity}</p>
                    </div>
                  )}
                  {problem.spaceComplexity && (
                    <div className="rounded-lg bg-tint/60 border border-border/50 p-3">
                      <span className="text-xs font-semibold text-secondary">Space Complexity</span>
                      <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-foreground">{problem.spaceComplexity}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Notes */}
            {problem.notes && (
              <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
                <CardHeader className="pb-2.5 p-0">
                  <CardTitle className="text-sm font-bold text-foreground">Personal Notes</CardTitle>
                </CardHeader>
                <CardContent className="p-0 pt-2">
                  <p className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed text-foreground">
                    {problem.notes}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: Examples & Edge Cases */}
          <div>
            <ExamplesViewer testCases={problem.testCases} />
          </div>
        </div>
      )}

      {/* Tab 3: Hints & Approaches */}
      {activeTab === "hints" && (
        <div className="space-y-4">
          {/* Hints */}
          <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
            <CardHeader className="pb-2.5 p-0">
              <CardTitle className="text-sm font-bold text-foreground">
                Hints ({hints.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 pt-2">
              {hints.length === 0 ? (
                <p className="text-xs text-secondary">
                  No hints recorded yet.
                </p>
              ) : (
                <ol className="space-y-2">
                  {hints.map((hint, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 rounded-lg bg-tint/60 border border-border/50 p-3 text-xs leading-relaxed"
                    >
                      <span className="shrink-0 font-mono text-xs font-bold text-accent-orange tabular-nums">
                        Hint {i + 1}
                      </span>
                      <span className="leading-relaxed text-foreground">{hint as string}</span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>

          {/* Approaches */}
          <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
            <CardHeader className="pb-2.5 p-0">
              <CardTitle className="text-sm font-bold text-foreground">
                Approaches ({approaches.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-0 pt-2">
              {approaches.length === 0 ? (
                <p className="text-xs text-secondary">
                  No approaches recorded yet.
                </p>
              ) : (
                approaches.map((approach, i) => (
                  <div key={i}>
                    {i > 0 && <Separator className="my-3 border-border/60" />}
                    <h3 className="font-bold text-xs sm:text-sm text-foreground">
                      {(approach as { title: string }).title}
                    </h3>
                    <p className="mt-1 whitespace-pre-wrap text-xs sm:text-sm text-secondary leading-relaxed">
                      {(approach as { description: string }).description}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function ProblemDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div role="status" className="flex items-center justify-center py-24"><span className="sr-only">Loading…</span>
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <ProblemDetailContent params={params} />
    </Suspense>
  );
}
