// =============================================================================
// Roadmap Import Preview Dialog (Custom & Generated Roadmaps)
// =============================================================================

"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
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
import {
  Loader2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Check,
  Plus,
  ArrowRight,
} from "lucide-react";
import type { MatchSource, RoadmapDraft, ResolvedDraft } from "@/lib/custom-roadmap/types";
import type { RoadmapProposal } from "@/lib/recommendations/roadmap-proposals";
import type { UserRoadmapData } from "@/lib/recommendations/roadmap";
import type {
  CandidateProblem,
  TitleResolutionResult,
} from "@/lib/custom-roadmap/leetcode-resolver";
import { normalizeTitle } from "@/lib/custom-roadmap/parser";

export interface PreviewItem {
  id: string; // e.g. w1-d1-q0
  weekNumber: number;
  dayNumber: number;
  inputTitle: string;
  normalizedTitle: string;
  leetcodeQuestionId?: number;
  slug?: string;
  resolvedTitle?: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  status: "already-tracked" | "to-import" | "not-found" | "ambiguous" | "paid-only" | "duplicate";
  matchSource?: MatchSource;
  selectedForImport: boolean;
  candidates?: CandidateProblem[];
  suggestions?: string[];
  paidOnly?: boolean;
}

export interface RoadmapImportPreviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customDraft?: RoadmapDraft | null;
  localResolved?: ResolvedDraft | null;
  generatedDraftId?: string | null;
  generatedProposal?: RoadmapProposal | null;
  onCompleted: (roadmap: UserRoadmapData) => void;
}

interface ImportReportState {
  imported: number[];
  alreadyExisted: number[];
  failed: Array<{ questionNumber: number; reason: string }>;
}

function getInitialItems(
  customDraft?: RoadmapDraft | null,
  localResolved?: ResolvedDraft | null,
  generatedProposal?: RoadmapProposal | null
): { items: PreviewItem[]; unresolvedTitles: string[] } {
  if (generatedProposal) {
    const genItems: PreviewItem[] = generatedProposal.problems.map((p, idx) => ({
      id: `gen-w${p.weekNumber}-d${p.dayNumber}-q${idx}`,
      weekNumber: p.weekNumber,
      dayNumber: p.dayNumber,
      inputTitle: p.title,
      normalizedTitle: normalizeTitle(p.title),
      leetcodeQuestionId: p.questionNumber,
      resolvedTitle: p.title,
      difficulty: p.difficulty,
      status: "to-import",
      selectedForImport: true,
    }));
    return { items: genItems, unresolvedTitles: [] };
  }

  if (!customDraft) {
    return { items: [], unresolvedTitles: [] };
  }

  const initialItems: PreviewItem[] = [];
  const unresolvedTitlesSet = new Set<string>();
  const seenLcIds = new Set<number>();
  const seenTitles = new Set<string>();

  for (const week of customDraft.weeks) {
    for (const day of week.days) {
      day.questions.forEach((q, qIdx) => {
        const norm = normalizeTitle(q.title);
        const id = `w${week.weekNumber}-d${day.dayNumber}-q${qIdx}`;

        const resolvedWeek = localResolved?.weeks.find((w) => w.weekNumber === week.weekNumber);
        const resolvedDay = resolvedWeek?.days.find((d) => d.dayNumber === day.dayNumber);
        const resolvedQ = resolvedDay?.questions[qIdx];

        if (resolvedQ && resolvedQ.status === "matched") {
          const lcId =
            resolvedQ.leetcodeId ||
            (resolvedQ as { matchedLeetcodeId?: number }).matchedLeetcodeId;
          let isDup = false;
          if (lcId && seenLcIds.has(lcId)) isDup = true;
          if (norm && seenTitles.has(norm)) isDup = true;

          if (lcId) seenLcIds.add(lcId);
          if (norm) seenTitles.add(norm);

          initialItems.push({
            id,
            weekNumber: week.weekNumber,
            dayNumber: day.dayNumber,
            inputTitle: q.title,
            normalizedTitle: norm,
            leetcodeQuestionId: lcId,
            resolvedTitle: resolvedQ.matchedTitle || q.title,
            difficulty: resolvedQ.difficulty,
            status: isDup ? "duplicate" : "already-tracked",
            matchSource: resolvedQ.matchSource,
            selectedForImport: false,
          });
        } else {
          if (norm) unresolvedTitlesSet.add(q.title);
          initialItems.push({
            id,
            weekNumber: week.weekNumber,
            dayNumber: day.dayNumber,
            inputTitle: q.title,
            normalizedTitle: norm,
            difficulty: "MEDIUM",
            status: "not-found",
            selectedForImport: false,
          });
        }
      });
    }
  }

  return { items: initialItems, unresolvedTitles: Array.from(unresolvedTitlesSet) };
}

export function RoadmapImportPreviewDialog(props: RoadmapImportPreviewDialogProps) {
  if (!props.open) return null;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <RoadmapImportPreviewModalContent {...props} />
    </Dialog>
  );
}

function RoadmapImportPreviewModalContent({
  onOpenChange,
  customDraft,
  localResolved,
  generatedDraftId,
  generatedProposal,
  onCompleted,
}: RoadmapImportPreviewDialogProps) {
  const isGenerated = Boolean(generatedDraftId && generatedProposal);

  const initialData = useMemo(
    () => getInitialItems(customDraft, localResolved, generatedProposal),
    [customDraft, localResolved, generatedProposal]
  );

  const [step, setStep] = useState<"checking" | "preview" | "importing" | "result" | "error">(
    initialData.unresolvedTitles.length > 0 ? "checking" : "preview"
  );
  const [items, setItems] = useState<PreviewItem[]>(initialData.items);
  const [checkingProgress, setCheckingProgress] = useState({
    current: 0,
    total: initialData.unresolvedTitles.length,
  });
  const [importingProgress, setImportingProgress] = useState({ current: 0, total: 0 });
  const [report, setReport] = useState<ImportReportState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedRoadmap, setCompletedRoadmap] = useState<UserRoadmapData | null>(null);

  // Run LeetCode resolution chunking when there are unresolved titles
  useEffect(() => {
    const unresolvedList = initialData.unresolvedTitles;
    if (unresolvedList.length === 0) return;

    let isCancelled = false;

    async function runResolution() {
      const resolutionsMap = new Map<string, TitleResolutionResult>();
      const chunkSize = 25;

      try {
        for (let i = 0; i < unresolvedList.length; i += chunkSize) {
          if (isCancelled) return;
          const chunk = unresolvedList.slice(i, i + chunkSize);
          const res = await fetch("/api/roadmap/custom/resolve-leetcode", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ titles: chunk }),
          });

          if (res.ok) {
            const data = await res.json();
            const list: TitleResolutionResult[] = data.resolutions || [];
            for (const r of list) {
              resolutionsMap.set(r.normalizedTitle, r);
            }
          }

          if (!isCancelled) {
            setCheckingProgress({
              current: Math.min(i + chunkSize, unresolvedList.length),
              total: unresolvedList.length,
            });
          }
        }

        if (isCancelled) return;

        // Update items with LeetCode resolutions & duplicate detection
        setItems((prevItems) => {
          const seenProblemNumbers = new Set<number>();
          const seenNormTitles = new Set<string>();

          // Seed with already-tracked problems
          for (const it of prevItems) {
            if (it.status === "already-tracked") {
              if (it.leetcodeQuestionId) seenProblemNumbers.add(it.leetcodeQuestionId);
              if (it.normalizedTitle) seenNormTitles.add(it.normalizedTitle);
            }
          }

          return prevItems.map((item) => {
            if (item.status === "already-tracked" || item.status === "duplicate") {
              return item;
            }

            const resolution = resolutionsMap.get(item.normalizedTitle);
            if (!resolution) return item;

            if (resolution.status === "to-import" && resolution.problem) {
              const qNum = resolution.problem.questionNumber;
              const isDup = seenProblemNumbers.has(qNum) || seenNormTitles.has(item.normalizedTitle);
              if (!isDup) {
                seenProblemNumbers.add(qNum);
                seenNormTitles.add(item.normalizedTitle);
              }

              return {
                ...item,
                leetcodeQuestionId: qNum,
                slug: resolution.problem.slug,
                resolvedTitle: resolution.problem.title,
                difficulty: resolution.problem.difficulty,
                status: isDup ? "duplicate" : "to-import",
                selectedForImport: !isDup,
                paidOnly: resolution.problem.paidOnly,
              };
            }

            if (resolution.status === "paid-only") {
              return {
                ...item,
                leetcodeQuestionId: resolution.problem?.questionNumber,
                slug: resolution.problem?.slug,
                resolvedTitle: resolution.problem?.title,
                difficulty: resolution.problem?.difficulty || "MEDIUM",
                status: "paid-only",
                selectedForImport: false,
                paidOnly: true,
              };
            }

            if (resolution.status === "ambiguous") {
              return {
                ...item,
                status: "ambiguous",
                candidates: resolution.candidates || [],
                selectedForImport: false,
              };
            }

            return {
              ...item,
              status: "not-found",
              suggestions: resolution.suggestions || [],
              selectedForImport: false,
            };
          });
        });

        setStep("preview");
      } catch (err) {
        console.error("LeetCode resolution chunk failed", err);
        if (!isCancelled) setStep("preview");
      }
    }

    runResolution();

    return () => {
      isCancelled = true;
    };
  }, [initialData.unresolvedTitles]);

  // Handle Ambiguous candidate selection
  const handleSelectCandidate = (itemId: string, candidate: CandidateProblem) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        return {
          ...it,
          leetcodeQuestionId: candidate.questionNumber,
          slug: candidate.slug,
          resolvedTitle: candidate.title,
          difficulty: candidate.difficulty,
          status: "to-import",
          selectedForImport: true,
          candidates: undefined,
        };
      })
    );
  };

  // Handle "Did you mean" suggestion click
  const handleApplySuggestion = (itemId: string, suggestedTitle: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        return {
          ...it,
          inputTitle: suggestedTitle,
          resolvedTitle: suggestedTitle,
          normalizedTitle: normalizeTitle(suggestedTitle),
          status: "to-import",
          selectedForImport: true,
          suggestions: undefined,
        };
      })
    );
  };

  // Toggle selection for import
  const handleToggleSelect = (itemId: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, selectedForImport: !it.selectedForImport } : it))
    );
  };

  // Group items by Week and Day for the scrollable list
  const groupedWeeks = useMemo(() => {
    const map = new Map<number, Map<number, PreviewItem[]>>();
    for (const it of items) {
      if (!map.has(it.weekNumber)) {
        map.set(it.weekNumber, new Map());
      }
      const dayMap = map.get(it.weekNumber)!;
      if (!dayMap.has(it.dayNumber)) {
        dayMap.set(it.dayNumber, []);
      }
      dayMap.get(it.dayNumber)!.push(it);
    }
    return map;
  }, [items]);

  // Validation Summary statistics
  const summary = useMemo(() => {
    let newToImport = 0;
    let alreadyTracked = 0;
    let invalidOrDup = 0;

    for (const it of items) {
      if (it.status === "to-import") {
        newToImport++;
      } else if (it.status === "already-tracked") {
        alreadyTracked++;
      } else {
        invalidOrDup++;
      }
    }

    const totalValid = newToImport + alreadyTracked;
    const selectedToImportCount = items.filter(
      (it) => it.status === "to-import" && it.selectedForImport && it.leetcodeQuestionId
    ).length;

    return {
      newToImport,
      alreadyTracked,
      invalidOrDup,
      totalValid,
      selectedToImportCount,
    };
  }, [items]);

  // Confirm Import & Create Roadmap Handler
  const handleConfirmImportAndCreate = useCallback(
    async (importSelectedOnly: boolean) => {
      setErrorMessage(null);
      const selectedToImport = importSelectedOnly
        ? items.filter((it) => it.status === "to-import" && it.selectedForImport && it.leetcodeQuestionId)
        : [];

      const numbersToImport = Array.from(
        new Set(selectedToImport.map((it) => it.leetcodeQuestionId!).filter(Boolean))
      );

      const aggregatedReport: ImportReportState = {
        imported: [],
        alreadyExisted: [],
        failed: [],
      };

      if (numbersToImport.length > 0) {
        setStep("importing");
        setImportingProgress({ current: 0, total: numbersToImport.length });
      }

      // Generated roadmaps import their selections when confirmed.
      if (!isGenerated && numbersToImport.length > 0) {
        const chunkSize = 10;

        for (let i = 0; i < numbersToImport.length; i += chunkSize) {
          const chunk = numbersToImport.slice(i, i + chunkSize);
          try {
            const res = await fetch("/api/roadmap/custom/import-problems", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ questionNumbers: chunk }),
            });

            if (res.ok) {
              const json = await res.json();
              if (json.report) {
                aggregatedReport.imported.push(...json.report.imported);
                aggregatedReport.alreadyExisted.push(...json.report.alreadyExisted);
                aggregatedReport.failed.push(...json.report.failed);
              }
            } else {
              chunk.forEach((num) =>
                aggregatedReport.failed.push({
                  questionNumber: num,
                  reason: "Import request returned error",
                })
              );
            }
          } catch {
            chunk.forEach((num) =>
              aggregatedReport.failed.push({
                questionNumber: num,
                reason: "Network error during batch import",
              })
            );
          }

          setImportingProgress({
            current: Math.min(i + chunkSize, numbersToImport.length),
            total: numbersToImport.length,
          });
        }

        setReport(aggregatedReport);
      }

      // 2. Finalize Roadmap
      try {
        if (isGenerated && generatedDraftId) {
          const res = await fetch("/api/roadmap/confirm", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              draftId: generatedDraftId,
              selectedNumbers: numbersToImport,
            }),
          });

          const json = await res.json();
          if (!res.ok) {
            setErrorMessage(json.error || "Failed to finalize generated roadmap.");
            setStep("error");
            return;
          }

          setCompletedRoadmap(json.roadmap);
          setReport(json.importReport ?? null);
          if (numbersToImport.length === 0) {
            onCompleted(json.roadmap);
          } else {
            setStep("result");
          }
        } else if (customDraft) {
          const matches = new Map(items.map((item) => [item.id, item]));
          const difficultyTags = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" } as const;

          const updatedDraft: RoadmapDraft = {
            title: customDraft.title,
            weeks: customDraft.weeks.map((w) => ({
              ...w,
              days: w.days.map((d) => ({
                ...d,
                questions: d.questions.map((q, qIdx) => {
                  const key = `w${w.weekNumber}-d${d.dayNumber}-q${qIdx}`;
                  const match = matches.get(key);
                  if (!match?.resolvedTitle) return q;
                  return {
                    ...q,
                    title: match.resolvedTitle,
                    leetcodeId: match.leetcodeQuestionId ?? q.leetcodeId,
                    slug: match.slug ?? q.slug,
                    difficultyTag: match.leetcodeQuestionId ? difficultyTags[match.difficulty] : q.difficultyTag,
                  };
                }),
              })),
            })),
          };

          const res = await fetch("/api/roadmap/custom", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ draft: updatedDraft }),
          });

          const json = await res.json();
          if (!res.ok) {
            setErrorMessage(json.error || "Failed to save custom roadmap.");
            setStep("error");
            return;
          }

          setCompletedRoadmap(json.roadmap);
          if (numbersToImport.length === 0) {
            onCompleted(json.roadmap);
          } else {
            setStep("result");
          }
        }
      } catch (err) {
        console.error("Roadmap creation failed", err);
        setErrorMessage("Network error finalizing roadmap. Please try again.");
        setStep("error");
      }
    },
    [items, isGenerated, generatedDraftId, customDraft, onCompleted]
  );

  const handleFinish = () => {
    if (completedRoadmap) {
      onCompleted(completedRoadmap);
    } else {
      onOpenChange(false);
    }
  };

  return (
    <DialogContent size="xl">
        {/* Header */}
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-foreground">
            {step === "checking"
              ? "Checking problems with LeetCode…"
              : step === "importing"
              ? "Importing LeetCode problems..."
              : step === "result"
              ? "Roadmap Ready!"
              : "Roadmap Import Preview"}
          </DialogTitle>
          <DialogDescription className="text-xs text-secondary mt-1">
            {step === "checking"
              ? "Resolving unresolved titles against LeetCode in chunks of 25."
              : step === "importing"
              ? "Adding the selected problems to your Problems list."
              : "Review the matches and choose which questions to import from LeetCode."}
          </DialogDescription>
        </DialogHeader>

        {/* Scrollable Body */}
        <p role="status" className="sr-only">{step === "checking" ? `Checked ${checkingProgress.current} of ${checkingProgress.total} questions.` : step === "importing" ? `Imported ${importingProgress.current} of ${importingProgress.total} questions.` : step === "result" ? "Roadmap created." : ""}</p>
      <DialogBody className="space-y-6 py-4">
          {/* Step: Checking Progress */}
          {step === "checking" && (
            <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Check problems with LeetCode ({checkingProgress.current}/{checkingProgress.total})
                </p>
                <p className="text-xs text-secondary max-w-sm">
                  Checking canonical numbers, titles, and difficulty via LeetCode with 24-hour database caching.
                </p>
              </div>
              <div aria-hidden="true" className="w-full max-w-md bg-tint rounded-full h-2 overflow-hidden border border-border/60">
                <div
                  className="bg-primary h-full origin-left w-full transition-transform duration-300"
                  style={{ transform: `scaleX(${checkingProgress.total > 0 ? checkingProgress.current / checkingProgress.total : 0})` }}
                />
              </div>
            </div>
          )}

          {/* Step: Importing Progress */}
          {step === "importing" && (
            <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Importing problems
                  {!isGenerated && ` (${importingProgress.current}/${importingProgress.total})`}
                </p>
                <p className="text-xs text-secondary max-w-sm">
                  Adding LeetCode problem details to your tracker.
                </p>
              </div>
              <div aria-hidden="true" className="w-full max-w-md bg-tint rounded-full h-2 overflow-hidden border border-border/60">
                <div
                  className="bg-primary h-full origin-left w-full transition-transform duration-300"
                  style={{ transform: `scaleX(${importingProgress.total > 0 ? importingProgress.current / importingProgress.total : 0})` }}
                />
              </div>
            </div>
          )}

          {/* Step: Result Report */}
          {step === "result" && report && (
            <div className="space-y-4 py-2">
              <div className="rounded-xl border border-border/70 bg-tint/40 p-5 space-y-3">
                <div className="flex items-center gap-2 text-foreground font-bold text-sm">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  <span>Roadmap successfully created!</span>
                </div>
                <p className="text-xs text-secondary">
                  Your roadmap is ready, and its questions are linked to your Problems list.
                </p>
                <div className="grid grid-cols-3 gap-3 pt-2 text-center text-xs">
                  <div className="rounded-lg bg-card p-3 border border-border/60 shadow-xs">
                    <span className="block text-lg font-bold text-emerald-500 font-mono tabular-nums">
                      {report.imported.length}
                    </span>
                    <span className="text-secondary text-[11px] font-medium">Imported</span>
                  </div>
                  <div className="rounded-lg bg-card p-3 border border-border/60 shadow-xs">
                    <span className="block text-lg font-bold text-foreground font-mono tabular-nums">
                      {report.alreadyExisted.length}
                    </span>
                    <span className="text-secondary text-[11px] font-medium">Already in Problems</span>
                  </div>
                  <div className="rounded-lg bg-card p-3 border border-border/60 shadow-xs">
                    <span className="block text-lg font-bold text-rose-500 font-mono tabular-nums">
                      {report.failed.length}
                    </span>
                    <span className="text-secondary text-[11px] font-medium">Failed</span>
                  </div>
                </div>
              </div>

              {report.failed.length > 0 && (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs space-y-2">
                  <span className="font-semibold text-destructive flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4" />
                    Review these questions in your roadmap. Level Up kept them as custom entries:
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

          {/* Error Message banner */}
          {errorMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Preview Validation Summary & Problem List */}
          {(step === "preview" || step === "error") && (
            <>
              {/* Preview Validation Summary Cards */}
              <div className="rounded-xl bg-tint/60 border border-border/70 p-4 space-y-3.5 text-xs min-w-0">
                <div className="flex items-center justify-between font-bold text-foreground">
                  <span className="text-xs uppercase tracking-wider text-secondary font-semibold">
                    Preview Validation Summary:
                  </span>
                  <span className="text-secondary text-xs font-medium font-mono tabular-nums">
                    {summary.totalValid} valid problem{summary.totalValid === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-card border border-border/70 p-3 text-center shadow-xs">
                    <div className="text-lg font-bold text-emerald-600 font-mono tabular-nums">
                      {summary.newToImport}
                    </div>
                    <div className="text-[11px] text-secondary font-medium mt-0.5">
                      New to Import
                    </div>
                  </div>

                  <div className="rounded-xl bg-card border border-border/70 p-3 text-center shadow-xs">
                    <div className="text-lg font-bold text-foreground font-mono tabular-nums">
                      {summary.alreadyTracked}
                    </div>
                    <div className="text-[11px] text-secondary font-medium mt-0.5">
                      Matched
                    </div>
                  </div>

                  <div className="rounded-xl bg-card border border-border/70 p-3 text-center shadow-xs">
                    <div className="text-lg font-bold text-amber-600 font-mono tabular-nums">
                      {summary.invalidOrDup}
                    </div>
                    <div className="text-[11px] text-secondary font-medium mt-0.5">
                      Invalid / Duplicate
                    </div>
                  </div>
                </div>
              </div>

              {/* Problem List Grouped by Week and Day */}
              <div className="virtual-list space-y-6">
                {Array.from(groupedWeeks.entries()).map(([weekNum, dayMap]) => (
                  <div key={weekNum} className="space-y-3 border-b border-border/40 pb-5 last:border-b-0">
                    <h3 className="text-xs font-bold tracking-tight text-foreground uppercase flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-primary inline-block" />
                      Week {weekNum}
                    </h3>

                    <div className="space-y-3">
                      {Array.from(dayMap.entries()).map(([dayNum, dayItems]) => (
                        <div key={dayNum} className="space-y-2 rounded-xl bg-tint/20 border border-border/50 p-3">
                          <h4 className="text-[11px] font-semibold text-secondary">
                            Day {dayNum} ({dayItems.length} problem{dayItems.length === 1 ? "" : "s"})
                          </h4>

                          <div className="space-y-2">
                            {dayItems.map((item) => (
                              <div
                                key={item.id}
                                className={`rounded-lg border p-3 transition-colors ${
                                  item.status === "to-import" && item.selectedForImport
                                    ? "border-primary/40 bg-card shadow-xs"
                                    : item.status === "already-tracked"
                                    ? "border-border/60 bg-card/60"
                                    : "border-border/60 bg-card/40"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-3 min-w-0">
                                    {item.status === "to-import" ? (
                                      <input
                                        id={`select-${item.id}`}
                                        name="selected-problem"
                                        type="checkbox"
                                        checked={item.selectedForImport}
                                        onChange={() => handleToggleSelect(item.id)}
                                        className="h-4 w-4 mt-0.5 rounded border-border text-primary focus-visible:ring-ring shrink-0 cursor-pointer"
                                      />
                                    ) : (
                                      <div className="w-4 h-4 mt-0.5 shrink-0" />
                                    )}

                                    <div className="min-w-0 space-y-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        {item.leetcodeQuestionId != null && (
                                          <span translate="no" className="font-mono text-xs font-bold text-secondary">
                                            #{item.leetcodeQuestionId}
                                          </span>
                                        )}
                                        <label htmlFor={item.status === "to-import" ? `select-${item.id}` : undefined} className="text-xs font-bold text-foreground [overflow-wrap:anywhere]">
                                          {item.resolvedTitle || item.inputTitle}
                                        </label>
                                      </div>

                                      {/* Difficulty & Details */}
                                      <div className="flex items-center gap-2">
                                        <Badge
                                          variant="outline"
                                          className={`text-[10px] px-1.5 py-0 font-medium ${
                                            item.difficulty === "EASY"
                                              ? "text-emerald-600 bg-emerald-500/10 border-emerald-500/20"
                                              : item.difficulty === "MEDIUM"
                                              ? "text-amber-600 bg-amber-500/10 border-amber-500/20"
                                              : "text-rose-600 bg-rose-500/10 border-rose-500/20"
                                          }`}
                                        >
                                          {item.difficulty}
                                        </Badge>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Status Badges */}
                                  <div className="shrink-0 flex items-center gap-1.5">
                                    {item.status === "already-tracked" && (
                                      <Badge
                                        variant="secondary"
                                        className="gap-1 text-[11px] font-semibold bg-tint/80 text-foreground border border-border/70"
                                      >
                                        <Check className="h-3 w-3 text-emerald-600" />
                                        {item.matchSource === "catalog" ? "Catalog match" : "Already in Problems"}
                                      </Badge>
                                    )}

                                    {item.status === "to-import" && (
                                      <Badge
                                        variant="secondary"
                                        className="gap-1 text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/30"
                                      >
                                        <Plus className="h-3 w-3" />
                                        To import
                                      </Badge>
                                    )}

                                    {item.status === "duplicate" && (
                                      <Badge
                                        variant="outline"
                                        className="text-[11px] font-semibold text-secondary bg-tint/50 border-border/70"
                                      >
                                        Duplicate
                                      </Badge>
                                    )}

                                    {item.status === "paid-only" && (
                                      <Badge
                                        variant="outline"
                                        className="text-[11px] font-semibold text-amber-600 bg-amber-500/10 border-amber-500/30"
                                      >
                                        Paid-only
                                      </Badge>
                                    )}

                                    {item.status === "ambiguous" && (
                                      <Badge
                                        variant="outline"
                                        className="gap-1 text-[11px] font-semibold text-amber-600 bg-amber-500/10 border-amber-500/30"
                                      >
                                        <HelpCircle className="h-3 w-3" />
                                        Ambiguous
                                      </Badge>
                                    )}

                                    {item.status === "not-found" && (
                                      <Badge
                                        variant="outline"
                                        className="text-[11px] font-semibold text-secondary bg-tint/40 border-border/60"
                                      >
                                        Not found
                                      </Badge>
                                    )}
                                  </div>
                                </div>

                                {/* Ambiguous: Candidate Options to Pick From */}
                                {item.status === "ambiguous" && item.candidates && item.candidates.length > 0 && (
                                  <div className="mt-2.5 pt-2 border-t border-border/40 space-y-1.5">
                                    <span className="text-[11px] text-secondary font-medium">
                                      Multiple matches found. Select one:
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {item.candidates.map((c) => (
                                        <button
                                          key={c.questionNumber}
                                          type="button"
                                          onClick={() => handleSelectCandidate(item.id, c)}
                                          className="text-xs px-2.5 py-1 rounded-lg border border-border/70 bg-card hover:bg-tint hover:border-foreground/30 font-medium text-foreground transition-colors flex items-center gap-1.5"
                                        >
                                          <span translate="no" className="font-mono text-[11px] text-secondary font-bold">
                                            #{c.questionNumber}
                                          </span>
                                          <span>{c.title}</span>
                                          <Badge variant="outline" className="text-[9px] px-1 py-0">
                                            {c.difficulty}
                                          </Badge>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* Not found: Did you mean suggestions */}
                                {item.status === "not-found" && item.suggestions && item.suggestions.length > 0 && (
                                  <div className="mt-2.5 pt-2 border-t border-border/40 space-y-1">
                                    <span className="text-[11px] text-secondary font-medium">
                                      Did you mean:
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {item.suggestions.map((sug) => (
                                        <button
                                          key={sug}
                                          type="button"
                                          onClick={() => handleApplySuggestion(item.id, sug)}
                                          className="text-xs px-2 py-0.5 rounded-md border border-border/70 bg-tint/40 hover:bg-tint font-medium text-primary hover:underline transition-colors"
                                        >
                                          {sug}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogBody>

        {/* Fixed Footer */}
        <DialogFooter className="flex items-center justify-between sm:justify-between w-full">
          {step === "result" ? (
            <div className="w-full flex justify-end">
              <Button type="button" size="sm" onClick={handleFinish} className="rounded-xl font-semibold text-xs h-9">
                Close and View Roadmap
                <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
              </Button>
            </div>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={step === "checking" || step === "importing"}
                className="rounded-xl font-medium text-xs text-secondary hover:text-foreground h-9"
              >
                Cancel
              </Button>

              <div className="flex items-center gap-2">
                {summary.selectedToImportCount > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleConfirmImportAndCreate(false)}
                    disabled={step === "checking" || step === "importing"}
                    className="rounded-xl font-semibold text-xs h-9 border-border/70"
                  >
                    Create Without LeetCode Import
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleConfirmImportAndCreate(true)}
                  disabled={step === "checking" || step === "importing"}
                  className="rounded-xl font-semibold text-xs h-9 shadow-xs"
                >
                  {summary.selectedToImportCount > 0
                    ? `Import ${summary.selectedToImportCount} and Create Roadmap`
                    : "Create Roadmap"}
                </Button>
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    );
}
