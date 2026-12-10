"use client";

import React, { useDeferredValue, useState, useEffect, useMemo } from "react";
import { useUrlValue } from "@/lib/use-url-value";
import { confirmDiscardChanges, useUnsavedChanges } from "@/lib/use-unsaved-changes";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  HelpCircle,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import {
  parseQuestionLine,
  parseRoadmapText,
  serializeDraft,
} from "@/lib/custom-roadmap/parser";
import type {
  RoadmapDraft,
  WeekDraft,
  DayDraft,
  QuestionEntry,
  ResolvedDraft,
  Issue,
} from "@/lib/custom-roadmap/types";
import type { UserRoadmapData } from "@/lib/recommendations/roadmap";
import { RoadmapImportPreviewDialog } from "@/components/roadmap/roadmap-import-preview-dialog";

const EXAMPLE_PASTE_TEXT = `Week 1: Arrays & Hashing
Day 1
Two Sum
Contains Duplicate
Day 2
Valid Anagram
#49 Group Anagrams
Week 2
Day 1
https://leetcode.com/problems/valid-palindrome/`;

interface CustomRoadmapBuilderProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRoadmapSaved: (roadmap: UserRoadmapData) => void;
  initialDraft?: RoadmapDraft | null;
  existingActiveRoadmap?: boolean;
}

export function CustomRoadmapBuilder(props: CustomRoadmapBuilderProps) {
  if (!props.open) return null;
  return (
    <CustomRoadmapBuilderModal
      key={props.initialDraft ? "edit" : "new"}
      {...props}
    />
  );
}

function CustomRoadmapBuilderModal({
  open,
  onOpenChange,
  onRoadmapSaved,
  initialDraft,
  existingActiveRoadmap = false,
}: CustomRoadmapBuilderProps) {
  const [mode, setMode] = useUrlValue("builder", "form", ["form", "paste"]);
  const [title, setTitle] = useState(() => initialDraft?.title || "Custom Roadmap");
  const [weeks, setWeeks] = useState<WeekDraft[]>(() => {
    if (initialDraft?.weeks && initialDraft.weeks.length > 0) {
      return initialDraft.weeks;
    }
    return [
      {
        weekNumber: 1,
        title: "Arrays & Hashing",
        days: [
          {
            dayNumber: 1,
            questions: [
              { raw: "Two Sum", title: "Two Sum" },
              { raw: "Contains Duplicate", title: "Contains Duplicate" },
            ],
          },
          {
            dayNumber: 2,
            questions: [
              { raw: "Valid Anagram", title: "Valid Anagram" },
              { raw: "#49 Group Anagrams", title: "Group Anagrams", leetcodeId: 49 },
            ],
          },
        ],
      },
    ];
  });

  const [pasteText, setPasteText] = useState(() => {
    if (initialDraft?.weeks && initialDraft.weeks.length > 0) {
      return serializeDraft(initialDraft);
    }
    return EXAMPLE_PASTE_TEXT;
  });
  const [baseline] = useState(() => ({ title, weeks, pasteText }));
  const dirty = baseline.title !== title || baseline.weeks !== weeks || baseline.pasteText !== pasteText;
  useUnsavedChanges(dirty);
  const closeBuilder = () => {
    if (confirmDiscardChanges(dirty)) onOpenChange(false);
  };
  const deferredText = useDeferredValue(pasteText);
  const parsedText = useMemo(() => parseRoadmapText(deferredText, title), [deferredText, title]);
  const [collapsedWeeks, setCollapsedWeeks] = useState<Record<number, boolean>>({});
  const [showHelp, setShowHelp] = useState(false);
  const [showConfirmArchive, setShowConfirmArchive] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);

  // Resolution state
  const [resolvedDraft, setResolvedDraft] = useState<ResolvedDraft | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [resolutionError, setResolutionError] = useState(false);
  const [resolutionAttempt, setResolutionAttempt] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);

  // Current draft in memory
  const currentDraft: RoadmapDraft = useMemo(() => {
    if (mode === "form") {
      return { title, weeks };
    } else {
      return parsedText.draft;
    }
  }, [mode, title, weeks, parsedText]);

  // Current issues in memory
  const currentIssues: Issue[] = useMemo(() => {
    if (mode === "paste") {
      return parsedText.issues;
    } else {
      // Validate form draft
      const issues: Issue[] = [];
      const seenProblems = new Set<string>();

      weeks.forEach((w) => {
        if (w.weekNumber < 1 || w.weekNumber > 26) {
          issues.push({
            type: "error",
            message: `Week ${w.weekNumber} is outside the allowed range of 1 to 26.`,
          });
        }

        const totalQ = w.days.reduce((acc, d) => acc + d.questions.length, 0);
        if (totalQ === 0) {
          issues.push({
            type: "warning",
            message: `Week ${w.weekNumber} has no questions.`,
          });
        }

        w.days.forEach((d) => {
          if (d.dayNumber < 1 || d.dayNumber > 7) {
            issues.push({
              type: "error",
              message: `Week ${w.weekNumber}, Day ${d.dayNumber} is outside 1..7.`,
            });
          }
          if (d.questions.length > 10) {
            issues.push({
              type: "warning",
              message: `Week ${w.weekNumber}, Day ${d.dayNumber} has ${d.questions.length} questions (maximum 10 recommended).`,
            });
          }

          d.questions.forEach((q) => {
            const parsed = parseQuestionLine(q.raw || q.title);
            issues.push(...parsed.issues);

            const key = parsed.entry.slug
              ? `slug:${parsed.entry.slug}`
              : parsed.entry.leetcodeId !== undefined
              ? `lc:${parsed.entry.leetcodeId}`
              : `title:${parsed.entry.title.toLowerCase().trim()}`;

            if (seenProblems.has(key)) {
              issues.push({
                type: "warning",
                message: `Skipped duplicate problem “${q.title}” in week ${w.weekNumber}.`,
              });
            } else {
              seenProblems.add(key);
            }
          });
        });

      });

      return issues;
    }
  }, [mode, weeks, parsedText]);


  // Debounced live resolution API call
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsResolving(true);
      setResolutionError(false);
      try {
        const body = mode === "paste" ? { text: pasteText, title } : { draft: currentDraft };
        const res = await fetch("/api/roadmap/custom/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("Roadmap resolution unavailable");
        const json = await res.json();
        if (!controller.signal.aborted) setResolvedDraft(json.resolved);
      } catch {
        if (!controller.signal.aborted) {
          setResolutionError(true);
          setResolvedDraft(null);
        }
      } finally {
        if (!controller.signal.aborted) setIsResolving(false);
      }
    }, 350);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [mode, currentDraft, pasteText, title, resolutionAttempt]);

  // Mode switching
  const handleSwitchMode = (targetMode: "form" | "paste") => {
    setSwitchError(null);
    if (targetMode === mode) return;

    if (mode === "form" && targetMode === "paste") {
      // Serialize form draft to text
      const serialized = serializeDraft({ title, weeks });
      setPasteText(serialized);
      setMode("paste");
    } else if (mode === "paste" && targetMode === "form") {
      // Parse text; if blocking errors, stay in paste mode
      const { draft: parsedDraft, issues } = parseRoadmapText(pasteText, title);
      const blocking = issues.filter((i) => i.type === "error");
      if (blocking.length > 0) {
        setSwitchError(
          `Cannot switch to Form mode with ${blocking.length} blocking error(s). Please fix them first.`
        );
        return;
      }
      setWeeks(parsedDraft.weeks);
      setMode("form");
    }
  };

  // Form Mode: Week handlers
  const handleAddWeek = () => {
    if (weeks.length >= 26) return;
    const nextNum = weeks.length > 0 ? Math.max(...weeks.map((w) => w.weekNumber)) + 1 : 1;
    setWeeks([...weeks, { weekNumber: nextNum, days: [] }]);
  };

  const handleRemoveWeek = (weekNum: number) => {
    if (weeks.length <= 1) return;
    const week = weeks.find((item) => item.weekNumber === weekNum);
    if (week && (week.title || week.days.length) && !window.confirm(`Remove Week ${weekNum} and its questions?`)) return;
    setWeeks(weeks.filter((w) => w.weekNumber !== weekNum));
  };

  const toggleWeekCollapse = (weekNum: number) => {
    setCollapsedWeeks((prev) => ({ ...prev, [weekNum]: !prev[weekNum] }));
  };

  const handleWeekTitleChange = (weekNum: number, newTitle: string) => {
    setWeeks(
      weeks.map((w) => (w.weekNumber === weekNum ? { ...w, title: newTitle } : w))
    );
  };

  // Form Mode: Day handlers
  const handleDayTitleChange = (weekNum: number, dayNum: number, dTitle: string) => {
    setWeeks(
      weeks.map((w) => {
        if (w.weekNumber !== weekNum) return w;
        const dayExists = w.days.some((d) => d.dayNumber === dayNum);
        const newDays = dayExists
          ? w.days.map((d) => (d.dayNumber === dayNum ? { ...d, title: dTitle } : d))
          : [...w.days, { dayNumber: dayNum, title: dTitle, questions: [] }];
        return { ...w, days: newDays.sort((a, b) => a.dayNumber - b.dayNumber) };
      })
    );
  };

  const handleDayTextChange = (weekNum: number, dayNum: number, rawText: string) => {
    const rawLines = rawText.split("\n");
    const parsedQuestions: QuestionEntry[] = [];

    rawLines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const { entry } = parseQuestionLine(trimmed);
      parsedQuestions.push(entry);
    });

    setWeeks(
      weeks.map((w) => {
        if (w.weekNumber !== weekNum) return w;
        const dayExists = w.days.some((d) => d.dayNumber === dayNum);
        let updatedDays: DayDraft[];

        if (dayExists) {
          updatedDays = w.days.map((d) =>
            d.dayNumber === dayNum ? { ...d, questions: parsedQuestions } : d
          );
        } else {
          updatedDays = [
            ...w.days,
            { dayNumber: dayNum, questions: parsedQuestions },
          ];
        }

        // Filter out empty days without title
        updatedDays = updatedDays.filter(
          (d) => d.questions.length > 0 || (d.title && d.title.trim().length > 0)
        );

        return { ...w, days: updatedDays.sort((a, b) => a.dayNumber - b.dayNumber) };
      })
    );
  };

  // Suggestion accept handler: updates entry title with suggested problem
  const handleAcceptSuggestion = (
    weekNum: number,
    dayNum: number,
    oldRaw: string,
    suggestedTitle: string
  ) => {
    if (mode === "form") {
      setWeeks(
        weeks.map((w) => {
          if (w.weekNumber !== weekNum) return w;
          return {
            ...w,
            days: w.days.map((d) => {
              if (d.dayNumber !== dayNum) return d;
              return {
                ...d,
                questions: d.questions.map((q) =>
                  q.raw === oldRaw || q.title === oldRaw
                    ? { raw: suggestedTitle, title: suggestedTitle }
                    : q
                ),
              };
            }),
          };
        })
      );
    } else {
      // In paste mode, replace line in text
      const regex = new RegExp(`^${escapeRegex(oldRaw.trim())}$`, "m");
      setPasteText((prev) => prev.replace(regex, suggestedTitle));
    }
  };

  // Save handler: validates blocking errors and opens Roadmap Import Preview
  const handleSave = () => {
    setSaveError(null);
    const latest = mode === "paste" ? parseRoadmapText(pasteText, title) : { draft: currentDraft, issues: currentIssues };
    if (latest.issues.some((issue) => issue.type === "error")) {
      setSaveError("Fix the highlighted issues before creating the roadmap.");
      requestAnimationFrame(() => document.getElementById(mode === "paste" ? "custom-roadmap-text" : "roadmap-issues")?.focus());
      return;
    }

    if (!latest.draft.weeks.some((week) => week.days.some((day) => day.questions.length))) {
      setSaveError("Add at least one question before creating the roadmap.");
      return;
    }

    if (existingActiveRoadmap && !showConfirmArchive) {
      setShowConfirmArchive(true);
      requestAnimationFrame(() => document.getElementById("roadmap-archive-confirm")?.focus());
      return;
    }

    setShowConfirmArchive(false);
    setPreviewDialogOpen(true);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => next ? onOpenChange(true) : closeBuilder()}>
      <DialogContent size="xl" className="rounded-2xl border border-border/80 bg-card shadow-2xl">
        {/* Header */}
        <DialogHeader className="p-5 md:p-6 border-b border-border/60 bg-tint/20">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <DialogTitle className="text-lg font-bold text-foreground">
                Custom Roadmap Builder
              </DialogTitle>
              <DialogDescription className="text-xs text-secondary mt-0.5">
                Build your own weekly curriculum. Supports Form entry and structured Paste mode.
              </DialogDescription>
            </div>

            {/* Mode Toggle */}
            <div className="flex items-center gap-1 p-1 rounded-lg bg-tint/60 border border-border/60 self-start sm:self-auto">
              <Button
                type="button"
                size="sm"
                variant={mode === "form" ? "default" : "ghost"}
                onClick={() => handleSwitchMode("form")}
                aria-pressed={mode === "form"}
                className="h-7 px-2.5 text-xs font-semibold gap-1.5 rounded-md"
              >
                <FileText className="h-3.5 w-3.5" />
                Form Mode
              </Button>
              <Button
                type="button"
                size="sm"
                variant={mode === "paste" ? "default" : "ghost"}
                onClick={() => handleSwitchMode("paste")}
                aria-pressed={mode === "paste"}
                className="h-7 px-2.5 text-xs font-semibold gap-1.5 rounded-md"
              >
                <Code2 className="h-3.5 w-3.5" />
                Paste Text
              </Button>
            </div>
          </div>

          {/* Roadmap Name Input */}
          <div className="mt-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex-1">
              <label htmlFor="custom-roadmap-title" className="text-xs font-semibold text-secondary uppercase tracking-wider block mb-1">
                Roadmap Title
              </label>
              <Input
                name="roadmap-title"
                autoComplete="off"
                id="custom-roadmap-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. 8-Week High-Yield Interview Prep…"
                className="h-9 text-xs rounded-lg bg-tint/60 border-border/70"
                maxLength={200}
              />
            </div>
            {mode === "form" && (
              <div className="flex items-end gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddWeek}
                  disabled={weeks.length >= 26}
                  className="h-9 gap-1.5 rounded-lg text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Week ({weeks.length}/26)
                </Button>
              </div>
            )}
          </div>

          {switchError && (
            <div className="mt-2.5 p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{switchError}</span>
            </div>
          )}
        </DialogHeader>

        {/* Body Container */}
        <DialogBody className="space-y-4 py-4 min-w-0">
          {/* Confirmation Overlay if existing active roadmap needs archiving */}
          {showConfirmArchive && (
            <div className="rounded-xl border border-[#8F4A0B]/30 bg-[#FFE5C4]/40 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 text-accent-brown shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <h3 id="roadmap-archive-confirm" tabIndex={-1} className="text-xs font-bold text-foreground">
                    Replace Active Roadmap?
                  </h3>
                  <p className="text-xs text-secondary">
                    You currently have an active roadmap. Saving this new custom roadmap will
                    set your existing roadmap to inactive (it will not be deleted). Do you want
                    to continue?
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 justify-end pt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowConfirmArchive(false)}
                  className="h-8 text-xs rounded-lg"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  onClick={handleSave}
                  disabled={previewDialogOpen}
                  className="h-8 text-xs font-semibold rounded-lg"
                >
                  Confirm & Archive Previous
                </Button>
              </div>
            </div>
          )}

          {/* Mode A: Form Mode */}
          {mode === "form" && (
            <div className="space-y-3.5">
              {weeks.map((week) => {
                const isCollapsed = collapsedWeeks[week.weekNumber];
                return (
                  <div
                    key={week.weekNumber}
                    className="rounded-xl border border-border/70 bg-card shadow-xs overflow-hidden transition-colors"
                  >
                    {/* Week Header Card */}
                    <div className="flex items-center justify-between p-3 sm:p-3.5 bg-tint/30 border-b border-border/60">
                      <div className="flex items-center gap-2.5 flex-1 mr-3">
                        <span className="font-bold text-xs text-foreground shrink-0">
                          Week {week.weekNumber}
                        </span>
                        <Input
                          name="week-focus"
                          autoComplete="off"
                          aria-label={`Week ${week.weekNumber} Focus`}
                          value={week.title || ""}
                          onChange={(e) =>
                            handleWeekTitleChange(week.weekNumber, e.target.value)
                          }
                          placeholder="Optional week focus (e.g. Arrays & Hashing)…"
                          className="h-8 text-xs bg-tint/60 border-border/70 max-w-sm rounded-lg"
                        />
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleWeekCollapse(week.weekNumber)}
                          className="h-8 w-8 p-0 rounded-lg text-secondary hover:text-foreground"
                          aria-label={`Toggle Week ${week.weekNumber}`}
                            aria-expanded={!isCollapsed}
                        >
                          {isCollapsed ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronUp className="h-4 w-4" />
                          )}
                        </Button>
                        {weeks.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemoveWeek(week.weekNumber)}
                            className="h-8 w-8 p-0 text-destructive hover:text-destructive/80 rounded-lg"
                            aria-label={`Remove Week ${week.weekNumber}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* 7 Day Boxes + 8th Question of the week Box */}
                    {!isCollapsed && (
                      <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-2.5 bg-tint/10">
                        {[1, 2, 3, 4, 5, 6, 7].map((dayNum) => {
                          const dayDraft = week.days.find((d) => d.dayNumber === dayNum);
                          const dayText =
                            dayDraft?.questions.map((q) => q.raw || q.title).join("\n") || "";

                          // Detect header-like warning inside day box
                          const headerWarnings = (dayDraft?.questions || []).filter((q) =>
                            /^(?:week|wk|day)\s*\d+/i.test(q.raw)
                          );

                          return (
                            <div
                              key={dayNum}
                              className="rounded-lg border border-border/60 bg-card p-2 flex flex-col gap-1.5 shadow-xs"
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-foreground">
                                  Day {dayNum}
                                </span>
                                <span className="text-[10px] font-mono tabular-nums text-secondary">
                                  {dayDraft?.questions.length || 0}/10
                                </span>
                              </div>

                              <Input
                                name="day-topic"
                                autoComplete="off"
                                aria-label={`Week ${week.weekNumber}, Day ${dayNum} Topic`}
                                value={dayDraft?.title || ""}
                                onChange={(e) =>
                                  handleDayTitleChange(
                                    week.weekNumber,
                                    dayNum,
                                    e.target.value
                                  )
                                }
                                placeholder="Day topic (optional)…"
                                className="h-6 text-xs px-2 rounded-md bg-tint/40 border-border/60"
                              />

                              <Textarea
                                name="day-questions"
                                autoComplete="off"
                                aria-label={`Week ${week.weekNumber}, Day ${dayNum} Questions`}
                                value={dayText}
                                onChange={(e) =>
                                  handleDayTextChange(
                                    week.weekNumber,
                                    dayNum,
                                    e.target.value
                                  )
                                }
                                placeholder={"Two Sum\nContains Duplicate"}
                                rows={4}
                                className="text-xs resize-none rounded-md p-2 leading-relaxed bg-tint/20 border-border/60"
                              />

                              {headerWarnings.length > 0 && (
                                <p className="text-[10px] text-accent-brown leading-tight">
                                  Warning: Header-like line treated as question.
                                </p>
                              )}
                            </div>
                          );
                        })}

                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Mode B: Paste Text Mode */}
          {mode === "paste" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left Column: Editor & Controls */}
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center justify-between">
                  <label htmlFor="custom-roadmap-text" className="text-xs font-bold text-foreground">
                    Structured Text Input
                  </label>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPasteText(EXAMPLE_PASTE_TEXT)}
                      className="h-7 text-xs font-semibold rounded-md bg-card border-border/70"
                    >
                      Load Example
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowHelp(!showHelp)}
                      className="h-7 text-xs gap-1 rounded-md text-secondary hover:text-foreground"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      Help
                    </Button>
                  </div>
                </div>

                {showHelp && (
                  <div className="rounded-lg border border-border/70 bg-tint/40 p-3 text-xs space-y-1 text-secondary">
                    <p className="font-bold text-foreground">Grammar Rules:</p>
                    <ul className="list-disc list-inside space-y-1 text-xs">
                      <li><strong className="text-foreground">Week header:</strong> &quot;Week 1&quot;, &quot;Week 1: Arrays&quot;, &quot;Wk 2&quot; (1..26).</li>
                      <li><strong className="text-foreground">Day header:</strong> &quot;Day 1&quot;, &quot;Day 1: Intro&quot; (1..7).</li>
                      <li><strong className="text-foreground">LeetCode IDs:</strong> &quot;#49 Title&quot;, &quot;LC 49&quot;, &quot;LeetCode 49&quot;, or digits-only line.</li>
                      <li><strong className="text-foreground">LeetCode URLs:</strong> &quot;https://leetcode.com/problems/&lt;slug&gt;/&quot; (slug extracted).</li>
                      <li><strong className="text-foreground">Difficulty tag:</strong> (Easy), [Medium], - Hard.</li>
                      <li>Leading list markers (-, *, 1., 1)) are automatically stripped.</li>
                    </ul>
                  </div>
                )}

                <Textarea
                  name="structured-roadmap-text"
                  autoComplete="off"
                  spellCheck={false}
                  translate="no"
                  id="custom-roadmap-text"
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={18}
                  placeholder={EXAMPLE_PASTE_TEXT}
                  className="font-mono text-xs leading-relaxed p-3 rounded-lg bg-[#14221A] text-[#E8F0DF] border border-[#223528] min-h-64 md:min-h-96"
                />
              </div>

              {/* Right Column: Live Resolution Preview */}
              <div className="space-y-2.5 min-w-0">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    Live Parsed Preview
                    {isResolving && <Loader2 className="h-3 w-3 animate-spin text-accent-green" />}
                  </h3>
                  {resolvedDraft && (
                    <span className="text-xs font-mono tabular-nums text-secondary">
                      {resolvedDraft.totals.questions} problems in {resolvedDraft.totals.weeks} week(s)
                    </span>
                  )}
                </div>

                <div className="rounded-lg border border-border/70 bg-tint/20 p-3 max-h-[440px] overflow-y-auto overscroll-contain space-y-2.5">
                  {renderPreviewTree(resolvedDraft, handleAcceptSuggestion)}
                </div>
              </div>
            </div>
          )}

          {/* Shared Live Totals & Issue List in Form Mode (below form) */}
          {mode === "form" && (
            <div className="border-t border-border/60 pt-3.5 space-y-2.5">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                Live Resolution & Issues
                {isResolving && <Loader2 className="h-3 w-3 animate-spin text-accent-green" />}
              </h3>
              <div className="rounded-lg border border-border/70 bg-tint/20 p-3.5 space-y-2.5">
                {renderPreviewTree(resolvedDraft, handleAcceptSuggestion)}
              </div>
            </div>
          )}

          {resolutionError && (
            <div className="flex flex-wrap items-center gap-2">
              <p role="alert" className="text-sm text-destructive">The roadmap preview could not be refreshed.</p>
              <Button type="button" size="sm" variant="outline" onClick={() => setResolutionAttempt((attempt) => attempt + 1)}>
                Retry Preview
              </Button>
            </div>
          )}
          {/* Issues List */}
          <p role="status" className="sr-only">{isResolving ? "Checking roadmap questions…" : currentIssues.length ? `${currentIssues.length} roadmap issues.` : resolvedDraft ? "Roadmap preview updated." : ""}</p>
          {currentIssues.length > 0 && (
            <div id="roadmap-issues" tabIndex={-1} className="space-y-1.5">
              <h3 className="text-xs font-bold text-foreground">Issues Log ({currentIssues.length})</h3>
              <div className="virtual-list space-y-1 max-h-36 overflow-y-auto overscroll-contain">
                {currentIssues.map((issue, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-2 p-2 rounded-md text-xs ${
                      issue.type === "error"
                        ? "bg-destructive/10 text-destructive border border-destructive/20"
                        : "bg-[#FFE5C4]/50 text-[#8F4A0B] border border-[#8F4A0B]/30"
                    }`}
                  >
                    {issue.type === "error" ? (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    )}
                    <span>
                      {issue.line ? `Line ${issue.line}: ` : ""}
                      {issue.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {saveError && (
            <div className="p-2.5 rounded-lg bg-destructive/10 border border-destructive/20 text-xs text-destructive">
              {saveError}
            </div>
          )}
        </DialogBody>

        {/* Footer */}
        <DialogFooter className="p-3.5 sm:p-4 border-t border-border/60 bg-tint/20 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-secondary font-mono tabular-nums">
            {resolvedDraft ? (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">
                  {resolvedDraft.totals.matched} matched
                </span>
                <span>•</span>
                <span>{resolvedDraft.totals.custom} custom</span>
                {resolvedDraft.totals.suggested > 0 && (
                  <>
                    <span>•</span>
                    <span className="text-accent-brown font-semibold">
                      {resolvedDraft.totals.suggested} suggestions
                    </span>
                  </>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={closeBuilder}
              className="h-9 px-4 rounded-lg text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={previewDialogOpen}
              className="h-9 px-4 rounded-lg text-xs font-semibold gap-1.5"
            >
              Create Roadmap
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>

      <RoadmapImportPreviewDialog
        open={previewDialogOpen}
        onOpenChange={setPreviewDialogOpen}
        customDraft={previewDialogOpen && mode === "paste" ? parseRoadmapText(pasteText, title).draft : currentDraft}
        localResolved={resolvedDraft}
        onCompleted={(roadmap) => {
          onRoadmapSaved(roadmap);
          onOpenChange(false);
          setPreviewDialogOpen(false);
        }}
      />
    </Dialog>
  );
}

function renderPreviewTree(
  resolved: ResolvedDraft | null,
  onAcceptSuggestion: (wNum: number, dNum: number, oldRaw: string, newTitle: string) => void
) {
  if (!resolved || resolved.weeks.length === 0) {
    return (
      <div className="text-center py-6 text-xs text-secondary italic">
        No weeks or questions parsed yet. Enter questions in Form or Paste mode.
      </div>
    );
  }

  return (
    <div className="virtual-list space-y-2.5">
      {resolved.weeks.map((week) => (
        <div
          key={week.weekNumber}
          className="rounded-lg border border-border/60 bg-card p-2.5 space-y-2"
        >
          <div className="flex items-center justify-between border-b border-border/40 pb-1.5">
            <span className="text-xs font-bold text-foreground">
              Week {week.weekNumber}
              {week.title ? `: ${week.title}` : ""}
            </span>
            <span className="text-xs font-mono tabular-nums text-secondary">
              {week.days.reduce((acc, d) => acc + d.questions.length, 0)} questions
            </span>
          </div>

          <div className="space-y-2">
            {week.days.map((day) => (
              <div key={day.dayNumber} className="space-y-1">
                <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">
                  Day {day.dayNumber}
                  {day.title ? ` — ${day.title}` : ""}
                </span>

                <div className="space-y-1">
                  {day.questions.map((q, idx) => (
                    <div
                      key={idx}
                      className="flex flex-col gap-1 p-2 rounded-md bg-tint/40 text-xs border border-border/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 font-medium text-foreground [overflow-wrap:anywhere]">
                          {q.title}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Badge
                            variant={
                              q.difficulty.toLowerCase() === "easy"
                                ? "easy"
                                : q.difficulty.toLowerCase() === "medium"
                                ? "medium"
                                : "hard"
                            }
                            className="text-[10px] px-1.5 py-0 font-semibold"
                          >
                            {q.difficulty}
                          </Badge>

                          {q.status === "matched" && (
                            <Badge
                              variant="outline"
                              className={`text-[10px] px-1.5 py-0 rounded ${
                                q.matchSource === "user"
                                  ? "border-border/70 text-badge-solved-text bg-tint/60"
                                  : "border-border/70 text-secondary bg-tint/60"
                              }`}
                            >
                              {q.matchSource === "user" ? "Your Problem" : "Catalog"}
                            </Badge>
                          )}

                          {q.status === "suggested" && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 rounded border-[#8F4A0B]/30 text-[#8F4A0B] bg-[#FFE5C4]/50"
                            >
                              Suggested
                            </Badge>
                          )}

                          {q.status === "custom" && (
                            <Badge
                              variant="outline"
                              className="text-[10px] px-1.5 py-0 rounded text-secondary border-border/60"
                            >
                              Custom
                            </Badge>
                          )}
                        </div>
                      </div>

                      {/* Clickable Suggestions if status === 'suggested' */}
                      {q.status === "suggested" && q.suggestions && q.suggestions.length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/30">
                          <span className="text-[10px] text-secondary">Did you mean:</span>
                          {q.suggestions.map((s, sIdx) => (
                            <button
                              key={sIdx}
                              type="button"
                              onClick={() =>
                                onAcceptSuggestion(
                                  week.weekNumber,
                                  day.dayNumber,
                                  q.raw || q.title,
                                  s.title
                                )
                              }
                              className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-accent-green/10 text-accent-green hover:bg-accent-green/20 border border-accent-green/30 transition-colors"
                            >
                              + {s.title}
                            </button>
                          ))}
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
  );
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
