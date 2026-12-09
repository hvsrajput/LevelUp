// =============================================================================
// Import Proposal Dialog: Propose LeetCode Problems to Fill Roadmap Shortfalls (Change 3)
// =============================================================================

"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import type { RoadmapProposal } from "@/lib/recommendations/roadmap-proposals";
import type { UserRoadmapData } from "@/lib/recommendations/roadmap";

interface ImportBatchReport {
  imported: number[];
  alreadyExisted: number[];
  failed: Array<{ questionNumber: number; reason: string }>;
}

interface ImportProposalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draftId: string;
  proposal: RoadmapProposal;
  onCompleted: (roadmap: UserRoadmapData) => void;
}

export function ImportProposalDialog({
  open,
  onOpenChange,
  draftId,
  proposal,
  onCompleted,
}: ImportProposalDialogProps) {
  const [selectedNumbers, setSelectedNumbers] = useState<Set<number>>(
    () => new Set(proposal.problems.map((p) => p.questionNumber))
  );
  const [status, setStatus] = useState<"idle" | "submitting" | "result" | "error">("idle");
  const [report, setReport] = useState<ImportBatchReport | null>(null);
  const [completedRoadmap, setCompletedRoadmap] = useState<UserRoadmapData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const toggleProblem = (num: number) => {
    setSelectedNumbers((prev) => {
      const next = new Set(prev);
      if (next.has(num)) {
        next.delete(num);
      } else {
        next.add(num);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedNumbers.size === proposal.problems.length) {
      setSelectedNumbers(new Set());
    } else {
      setSelectedNumbers(new Set(proposal.problems.map((p) => p.questionNumber)));
    }
  };

  const handleConfirm = async (numbersToImport: number[]) => {
    setStatus("submitting");
    setErrorMessage(null);

    try {
      const res = await fetch("/api/roadmap/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId,
          selectedNumbers: numbersToImport,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.error || "Failed to confirm and import problems.");
        setStatus("error");
        return;
      }

      setCompletedRoadmap(json.roadmap);
      setReport(json.importReport);

      // If user chose "Create without them" or no problems to import, complete directly
      if (numbersToImport.length === 0) {
        onCompleted(json.roadmap);
      } else {
        setStatus("result");
      }
    } catch (err) {
      console.error("Confirm failed", err);
      setErrorMessage("Network error. Please try again.");
      setStatus("error");
    }
  };

  const handleFinish = () => {
    if (completedRoadmap) {
      onCompleted(completedRoadmap);
    } else {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(val) => (status !== "submitting" ? onOpenChange(val) : undefined)}>
      <DialogContent size="md">
        {/* Header with count and reason */}
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-foreground">
            Import Problems to Complete Your Roadmap
          </DialogTitle>
          <DialogDescription className="text-xs text-secondary mt-1">
            {proposal.problems.length} problem{proposal.problems.length === 1 ? "" : "s"} needed. {proposal.reason}
          </DialogDescription>
        </DialogHeader>

        {/* Scrollable Body */}
        <DialogBody className="space-y-4 py-4">
          <p role="status" className="sr-only">{status === "submitting" ? "Importing selected problems…" : status === "result" ? "Roadmap generated." : ""}</p>
          {status === "submitting" && (
            <div className="flex flex-col items-center justify-center py-12 space-y-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm font-medium text-foreground">
                Importing selected problems and building roadmap…
              </p>
              <p className="text-xs text-secondary">
                Fetching canonical metadata from LeetCode and updating syllabus.
              </p>
            </div>
          )}

          {status === "result" && report && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border border-border/70 bg-tint/40 p-4 space-y-2">
                <div className="flex items-center gap-2 text-foreground font-semibold text-sm">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  <span>Roadmap successfully generated!</span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 text-center text-xs">
                  <div className="rounded-md bg-card/60 p-2 border border-border/50">
                    <span className="block text-base font-bold tabular-nums text-emerald-500">
                      {report.imported.length}
                    </span>
                    <span className="text-secondary text-[11px]">Imported</span>
                  </div>
                  <div className="rounded-md bg-card/60 p-2 border border-border/50">
                    <span className="block text-base font-bold tabular-nums text-amber-500">
                      {report.alreadyExisted.length}
                    </span>
                    <span className="text-secondary text-[11px]">Already in Problems</span>
                  </div>
                  <div className="rounded-md bg-card/60 p-2 border border-border/50">
                    <span className="block text-base font-bold tabular-nums text-rose-500">
                      {report.failed.length}
                    </span>
                    <span className="text-secondary text-[11px]">Failed</span>
                  </div>
                </div>
              </div>

              {report.failed.length > 0 && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs space-y-1">
                  <span className="font-semibold text-destructive flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4" />
                    Some problems could not be fetched (roadmap completed with remaining):
                  </span>
                  <ul className="list-disc pl-5 text-secondary space-y-0.5">
                    {report.failed.map((f) => (
                      <li key={f.questionNumber}>
                        Problem #{f.questionNumber}: {f.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {(status === "idle" || status === "error") && (
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-border/50 pb-2 text-xs">
                <span className="text-secondary">
                  {selectedNumbers.size} of {proposal.problems.length} selected
                </span>
                <button
                  type="button"
                  onClick={toggleAll}
                  className="font-medium text-primary hover:underline"
                >
                  {selectedNumbers.size === proposal.problems.length ? "Deselect All" : "Select All"}
                </button>
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {proposal.problems.map((p) => {
                  const isChecked = selectedNumbers.has(p.questionNumber);
                  return (
                    <label
                      key={p.questionNumber}
                      className={`flex items-center justify-between gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                        isChecked
                          ? "border-primary/40 bg-primary/5"
                          : "border-border/60 bg-tint/20 hover:bg-tint/40"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          name="selected-problem"
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleProblem(p.questionNumber)}
                          className="h-4 w-4 rounded border-border text-primary focus-visible:ring-ring shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-foreground">
                              #{p.questionNumber}
                            </span>
                            <span className="text-xs font-medium text-foreground truncate">
                              {p.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                              {p.topic}
                            </Badge>
                            <span className="text-[11px] text-secondary">
                              Week {p.weekNumber}, Day {p.dayNumber}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {p.difficulty === "EASY" && (
                          <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-500 border border-emerald-500/20">
                            Easy
                          </span>
                        )}
                        {p.difficulty === "MEDIUM" && (
                          <span className="inline-flex items-center rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-500 border border-amber-500/20">
                            Medium
                          </span>
                        )}
                        {p.difficulty === "HARD" && (
                          <span className="inline-flex items-center rounded-md bg-rose-500/10 px-2 py-0.5 text-xs font-semibold text-rose-500 border border-rose-500/20">
                            Hard
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </DialogBody>

        {/* Footer Actions */}
        <DialogFooter className="gap-2 sm:gap-2">
          {status === "result" ? (
            <Button onClick={handleFinish} className="w-full sm:w-auto">
              View Roadmap
            </Button>
          ) : (
            <>
              <Button
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={status === "submitting"}
              >
                Cancel
              </Button>
              <Button
                variant="outline"
                onClick={() => handleConfirm([])}
                disabled={status === "submitting"}
              >
                Create without them
              </Button>
              <Button
                onClick={() => handleConfirm(Array.from(selectedNumbers))}
                disabled={status === "submitting"}
              >
                {status === "submitting" ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Importing…
                  </>
                ) : (
                  `Import and create roadmap (${selectedNumbers.size})`
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
