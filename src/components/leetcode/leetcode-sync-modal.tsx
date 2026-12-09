"use client";

import { useState, useMemo, useRef } from "react";
import { useEffect } from "react";
import { useUrlValue } from "@/lib/use-url-value";
import { LoadingSkeleton, Skeleton } from "@/components/ui/skeleton";
import { confirmDiscardChanges, useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  CONSOLE_IMPORT_SCRIPT,
  type PreviewImportResult,
} from "@/lib/leetcode/paste-import";
import {
  previewLeetCodeImportAction,
  confirmLeetCodeImportAction,
  importProblemNumbersChunkAction,
} from "@/actions/leetcode-import";
import { parseProblemNumbers } from "@/lib/leetcode/parse-problem-numbers";
import type { ImportNumberItemResult } from "@/lib/leetcode/sync-service";
import {
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Link as LinkIcon,
  DownloadCloud,
  Hash,
  Clock,
  FileCode,
  Copy,
  Check,
  Info,
} from "lucide-react";

interface LeetCodeSyncModalProps {
  onSyncComplete?: () => void;
}

export function LeetCodeSyncModal({ onSyncComplete }: LeetCodeSyncModalProps) {
  const router = useRouter();
  const [section, setSection] = useUrlValue("leetcode", "closed", ["closed", "link", "sync24h", "paste", "importNumber"]);
  const open = section !== "closed";
  const tab = open ? section : "link";

  // Account link state
  const [linkedUsername, setLinkedUsername] = useState<string | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [isLoadingAccount, setIsLoadingAccount] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [isUnlinking, setIsUnlinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkSuccess, setLinkSuccess] = useState<string | null>(null);

  // 24h sync state
  const [isSyncing24h, setIsSyncing24h] = useState(false);
  const [sync24hResult, setSync24hResult] = useState<{
    syncedCount: number;
    skippedCount: number;
    failedTitles: string[];
    syncedProblems: Array<{
      title: string;
      questionId: number;
      difficulty: string;
      isNew: boolean;
    }>;
  } | null>(null);
  const [sync24hError, setSync24hError] = useState<string | null>(null);

  // Paste import state
  const [pastedJson, setPastedJson] = useState("");
  const [hasCopiedScript, setHasCopiedScript] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [preview, setPreview] = useState<PreviewImportResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmSuccess, setConfirmSuccess] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  // Import by number state
  const [questionNumberInput, setQuestionNumberInput] = useState("");
  const [isImportingNumbers, setIsImportingNumbers] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number } | null>(null);
  const [numberImportResults, setNumberImportResults] = useState<ImportNumberItemResult[]>([]);
  const [importNumberError, setImportNumberError] = useState<string | null>(null);
  const isCancelledRef = useRef(false);

  const parsedNumbers = useMemo(
    () => parseProblemNumbers(questionNumberInput),
    [questionNumberInput]
  );

  const summaryLine = useMemo(() => {
    if (numberImportResults.length === 0) return null;
    const imported = numberImportResults.filter((r) => r.outcome === "IMPORTED").length;
    const alreadyTracked = numberImportResults.filter((r) => r.outcome === "ALREADY_TRACKED").length;
    const failed = numberImportResults.filter((r) => r.outcome === "FAILED").length;
    const notFound = numberImportResults.filter((r) => r.outcome === "NOT_FOUND").length;
    const paidOnly = numberImportResults.filter((r) => r.outcome === "PAID_ONLY").length;

    const parts: string[] = [];
    if (imported > 0) parts.push(`Imported ${imported}`);
    if (alreadyTracked > 0) parts.push(`already tracked ${alreadyTracked}`);
    if (paidOnly > 0) parts.push(`paid only ${paidOnly}`);
    if (notFound > 0) parts.push(`not found ${notFound}`);
    if (failed > 0) parts.push(`failed ${failed}`);

    return parts.length > 0 ? parts.join(", ") : null;
  }, [numberImportResults]);

  const failedCount = useMemo(
    () => numberImportResults.filter((r) => r.outcome === "FAILED").length,
    [numberImportResults]
  );

  const draftDirty = open && Boolean(pastedJson.trim() && !confirmSuccess ||
    usernameInput.trim() && usernameInput.trim() !== linkedUsername || questionNumberInput.trim() && !numberImportResults.length);
  useUnsavedChanges(draftDirty);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    async function loadLinkStatus() {
      setIsLoadingAccount(true);
      setLinkError(null);
      try {
        const res = await fetch("/api/leetcode/link", { signal: controller.signal });
        if (!res.ok) throw new Error("Account request failed");
        const data = await res.json();
        if (controller.signal.aborted) return;
        setLinkedUsername(data.username);
        if (data.username) {
          setUsernameInput((input) => input || data.username);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLinkError("Could not check the linked account. Close this dialog and try again.");
        }
      } finally {
        if (!controller.signal.aborted) setIsLoadingAccount(false);
      }
    }
    const timer = window.setTimeout(() => void loadLinkStatus(), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open]);

  function setTab(value: string) {
    if (value === tab || confirmDiscardChanges(draftDirty)) setSection(value);
  }

  function handleOpenChange(newOpen: boolean) {
    if (newOpen) setSection("link");
    else if (confirmDiscardChanges(draftDirty)) setSection("closed", true);
  }

  async function handleLink() {
    if (!usernameInput.trim()) {
      setLinkError("Enter your LeetCode username.");
      document.getElementById("lc-username")?.focus();
      return;
    }

    setIsLinking(true);
    setLinkError(null);
    setLinkSuccess(null);

    try {
      const res = await fetch("/api/leetcode/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: usernameInput.trim() }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to link LeetCode profile.");
      }

      setLinkedUsername(data.username);
      setUsernameInput(data.username);
      setLinkSuccess(
        `Successfully linked ${data.username}! ${
          data.totalSolved !== undefined ? `(${data.totalSolved} solved)` : ""
        }`
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An error occurred.";
      setLinkError(message);
      document.getElementById("lc-username")?.focus();
    } finally {
      setIsLinking(false);
    }
  }

  async function handleUnlink() {
    if (!window.confirm("Unlink your LeetCode account? Your tracked problems will stay in Level Up.")) return;
    setIsUnlinking(true);
    setLinkError(null);
    setLinkSuccess(null);

    try {
      const res = await fetch("/api/leetcode/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unlink" }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to unlink account.");
      }

      setLinkedUsername(null);
      setUsernameInput("");
      setLinkSuccess("LeetCode account unlinked.");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An error occurred.";
      setLinkError(message);
    } finally {
      setIsUnlinking(false);
    }
  }

  async function handleSync24h() {
    setIsSyncing24h(true);
    setSync24hError(null);
    setSync24hResult(null);

    try {
      const res = await fetch("/api/leetcode/sync-24h", { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to sync recent submissions.");
      }

      setSync24hResult({
        syncedCount: data.syncedCount,
        skippedCount: data.skippedCount,
        failedTitles: data.failedTitles || [],
        syncedProblems: data.syncedProblems || [],
      });

      if (onSyncComplete && data.syncedCount > 0) {
        onSyncComplete();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An error occurred.";
      setSync24hError(message);
    } finally {
      setIsSyncing24h(false);
    }
  }

  async function handleCopyScript() {
    try {
      await navigator.clipboard.writeText(CONSOLE_IMPORT_SCRIPT);
      setHasCopiedScript(true);
      setTimeout(() => setHasCopiedScript(false), 2000);
    } catch {
      // ignore
    }
  }

  async function handlePreviewPaste() {
    if (!pastedJson.trim()) {
      setPreviewError("Paste the LeetCode JSON export before previewing.");
      document.getElementById("modal-paste-area")?.focus();
      return;
    }

    setIsPreviewing(true);
    setPreviewError(null);
    setPreview(null);
    setConfirmSuccess(null);
    setConfirmError(null);

    try {
      const res = await previewLeetCodeImportAction(pastedJson.trim());
      setPreview(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to parse payload.";
      setPreviewError(msg);
      document.getElementById("modal-paste-area")?.focus();
    } finally {
      setIsPreviewing(false);
    }
  }

  async function handleConfirmPaste() {
    if (!pastedJson.trim()) return;

    setIsConfirming(true);
    setConfirmError(null);

    try {
      const res = await confirmLeetCodeImportAction(pastedJson.trim());
      setConfirmSuccess(
        `Successfully imported ${res.importedCount} problem${
          res.importedCount === 1 ? "" : "s"
        }!`
      );
      if (onSyncComplete) {
        onSyncComplete();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to confirm import.";
      setConfirmError(msg);
    } finally {
      setIsConfirming(false);
    }
  }

  async function executeImport(numbersToImport: number[], isRetry = false) {
    if (!numbersToImport.length) return;

    setIsImportingNumbers(true);
    setImportNumberError(null);
    isCancelledRef.current = false;

    if (!isRetry) {
      setNumberImportResults([]);
    }

    const total = numbersToImport.length;
    setImportProgress({ current: 0, total });

    const chunkSize = 5;
    const chunks: number[][] = [];
    for (let i = 0; i < numbersToImport.length; i += chunkSize) {
      chunks.push(numbersToImport.slice(i, i + chunkSize));
    }

    let processedCount = 0;
    let anyImported = false;

    try {
      for (const chunk of chunks) {
        if (isCancelledRef.current) break;

        const report = await importProblemNumbersChunkAction(chunk);

        anyImported ||= report.results.some((item) => item.outcome === "IMPORTED" || item.outcome === "ALREADY_TRACKED");
        setNumberImportResults((prev) => {
          const map = new Map<number, ImportNumberItemResult>();
          for (const item of prev) {
            map.set(item.questionNumber, item);
          }
          for (const item of report.results) {
            map.set(item.questionNumber, item);
          }
          return Array.from(map.values());
        });

        processedCount += chunk.length;
        setImportProgress({
          current: Math.min(processedCount, total),
          total,
        });

        if (isCancelledRef.current) break;
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to import problems.";
      setImportNumberError(message);
    } finally {
      setIsImportingNumbers(false);
      setImportProgress(null);
      if (anyImported) {
        onSyncComplete?.();
        router.refresh();
      }
    }
  }

  function handleImportSubmit() {
    if (parsedNumbers.validNumbers.length === 0) {
      setImportNumberError("Enter at least one valid problem number, such as 1, 15, or 200.");
      document.getElementById("question-num")?.focus();
      return;
    }
    executeImport(parsedNumbers.validNumbers, false);
  }

  function handleCancelImport() {
    isCancelledRef.current = true;
  }

  function handleRetryFailed() {
    const failedNumbers = numberImportResults
      .filter((r) => r.outcome === "FAILED")
      .map((r) => r.questionNumber);
    if (failedNumbers.length > 0) {
      executeImport(failedNumbers, true);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="rounded-lg bg-card border-border/70 hover:bg-tint font-semibold text-xs text-foreground h-9"
        >
          <DownloadCloud className="mr-2 h-4 w-4 text-accent-orange" /> LeetCode Sync
        </Button>
      </DialogTrigger>

      <DialogContent size="lg" className="rounded-2xl border-border/70">
        <p role="status" className="sr-only">{linkSuccess || confirmSuccess || (hasCopiedScript ? "Script copied." : sync24hResult ? `${sync24hResult.syncedCount} problems synced.` : summaryLine)}</p>
        <DialogHeader>
          <DialogTitle className="text-lg font-bold tracking-tight text-foreground">LeetCode Integration</DialogTitle>
          <DialogDescription className="text-xs text-secondary mt-1">
            Import problems and sync your accepted submissions directly into LevelUp.
          </DialogDescription>
        </DialogHeader>

        {/* Tab navigation */}
        <div className="flex border-b border-border/70 text-xs font-semibold gap-1 px-6 md:px-8 pb-2 pt-2 bg-card shrink-0">
          <button
            type="button"
            onClick={() => setTab("link")}
            aria-pressed={tab === "link"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs ${
              tab === "link"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-secondary hover:text-foreground hover:bg-tint font-medium"
            }`}
          >
            <LinkIcon className="h-3.5 w-3.5" /> Account
          </button>
          <button
            type="button"
            onClick={() => setTab("sync24h")}
            aria-pressed={tab === "sync24h"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs ${
              tab === "sync24h"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-secondary hover:text-foreground hover:bg-tint font-medium"
            }`}
          >
            <Clock className="h-3.5 w-3.5" /> 24h Sync
          </button>
          <button
            type="button"
            onClick={() => setTab("paste")}
            aria-pressed={tab === "paste"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs ${
              tab === "paste"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-secondary hover:text-foreground hover:bg-tint font-medium"
            }`}
          >
            <FileCode className="h-3.5 w-3.5" /> Paste Import
          </button>
          <button
            type="button"
            onClick={() => setTab("importNumber")}
            aria-pressed={tab === "importNumber"}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs ${
              tab === "importNumber"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-secondary hover:text-foreground hover:bg-tint font-medium"
            }`}
          >
            <Hash className="h-3.5 w-3.5" /> Import by #
          </button>
        </div>

        <DialogBody className="space-y-4 py-4 min-w-0">

        {/* Tab 1: Account Link */}
        {tab === "link" && (
          <div className="space-y-4 py-2">
            {isLoadingAccount ? (
              <LoadingSkeleton label="Checking account status…" className="space-y-4">
                <div className="flex justify-between gap-3 rounded-xl border bg-tint/60 p-3.5">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-5 w-24" />
                </div>
                <Skeleton className="h-9 w-full max-w-sm" />
              </LoadingSkeleton>
            ) : (
              <>
                <div className="rounded-xl bg-tint/60 p-3.5 border border-border/70">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-foreground">Status</span>
                    {linkedUsername ? (
                      <Badge variant="solved" className="font-semibold text-xs">
                        Linked: <span translate="no">{linkedUsername}</span>
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-secondary rounded-md bg-card">
                        Not linked
                      </Badge>
                    )}
                  </div>
                  {linkedUsername && (
                    <div className="mt-2.5 flex items-center justify-between">
                      <a
                        href={`https://leetcode.com/u/${linkedUsername}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-secondary hover:text-foreground flex items-center gap-1 underline underline-offset-2 font-medium"
                      >
                        View LeetCode Profile <ExternalLink className="h-3 w-3" />
                      </a>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleUnlink}
                        disabled={isUnlinking}
                        className="h-7 text-xs rounded-md text-[#B42318] hover:bg-[#FFDDD8]"
                      >
                        {isUnlinking ? <><Loader2 className="h-3 w-3 animate-spin" /> Unlinking…</> : "Unlink Account"}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lc-username" className="text-xs font-semibold text-foreground">
                    LeetCode Username
                  </label>
                  <div className="flex gap-2">
                    <Input
                      name="leetcode-username"
                      autoComplete="off"
                      spellCheck={false}
                      translate="no"
                      id="lc-username"
                      aria-invalid={Boolean(linkError)}
                      aria-describedby={linkError ? "leetcode-link-error" : undefined}
                      onKeyDown={(event) => { if (event.key === "Enter") void handleLink(); }}
                      placeholder="e.g. neetcode…"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      disabled={isLinking}
                      className="bg-tint/50 border border-border/60 rounded-lg h-9 text-xs focus-visible:border-foreground/60"
                    />
                    <Button
                      onClick={handleLink}
                      disabled={isLinking}
                      className="shrink-0 rounded-lg font-semibold text-xs shadow-sm h-9"
                    >
                      {isLinking ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verifying…
                        </>
                      ) : (
                        "Link Profile"
                      )}
                    </Button>
                  </div>
                </div>

                {linkError && (
                  <div id="leetcode-link-error" className="flex items-center gap-2 rounded-lg bg-[#FFDDD8] border border-[#B42318]/20 p-2.5 text-xs text-[#B42318] font-medium">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{linkError}</span>
                  </div>
                )}

                {linkSuccess && (
                  <div className="flex items-center gap-2 rounded-lg bg-[#D6EEC6] border border-[#2D6A1E]/20 p-2.5 text-xs text-[#2D6A1E] font-medium">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>{linkSuccess}</span>
                  </div>
                )}

                <p className="text-xs text-secondary leading-normal">
                  Your LeetCode profile must be public so LevelUp can verify and sync your solved problems.
                </p>
              </>
            )}
          </div>
        )}

        {/* Tab 2: 24h Sync */}
        {tab === "sync24h" && (
          <div className="space-y-4 py-2">
            {!linkedUsername ? (
              <div className="rounded-xl border border-dashed border-border/70 bg-tint/40 p-6 text-center">
                <AlertCircle className="mx-auto h-7 w-7 text-accent-orange mb-2" />
                <p className="text-sm font-semibold text-foreground">LeetCode Account Not Linked</p>
                <p className="text-xs text-secondary mt-1 mb-4">
                  Link your LeetCode username in the Account tab first.
                </p>
                <Button size="sm" onClick={() => setTab("link")} className="rounded-lg h-8 text-xs font-semibold">
                  Go to Account Tab
                </Button>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-foreground">
                    Sync accepted LeetCode submissions from the last 24 hours.
                  </p>
                  <p className="text-xs text-secondary">
                    LeetCode provides up to 20 recent accepted submissions. Existing problems are marked as solved.
                  </p>
                </div>

                <Button
                  onClick={handleSync24h}
                  disabled={isSyncing24h}
                  className="w-full rounded-lg font-semibold text-xs shadow-sm h-9"
                >
                  {isSyncing24h ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Syncing Past 24h…
                    </>
                  ) : (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4" /> Sync Past 24 Hours
                    </>
                  )}
                </Button>

                {sync24hError && (
                  <div className="flex items-center gap-2 rounded-lg bg-[#FFDDD8] border border-[#B42318]/20 p-3 text-xs font-semibold text-[#B42318]">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{sync24hError}</span>
                  </div>
                )}

                {sync24hResult && (
                  <div className="rounded-xl bg-tint/60 border border-border/70 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between font-bold text-foreground">
                      <span>Sync Results:</span>
                      <Badge variant="solved" className="text-xs font-semibold font-mono tabular-nums">
                        {sync24hResult.syncedCount} synced
                      </Badge>
                    </div>

                    {sync24hResult.syncedProblems.length > 0 ? (
                      <ul className="space-y-1 max-h-36 overflow-y-auto">
                        {sync24hResult.syncedProblems.map((prob) => (
                          <li
                            key={prob.questionId}
                            className="flex items-center justify-between py-1 border-b border-border/40 last:border-0"
                          >
                            <span className="min-w-0 pr-2 font-medium text-foreground [overflow-wrap:anywhere]">
                              <span translate="no">#{prob.questionId}</span> {prob.title}
                            </span>
                            <span className="text-secondary text-[11px] font-medium">
                              {prob.isNew ? "New" : "Updated"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : sync24hResult.failedTitles.length === 0 && (
                      <p className="text-secondary py-2 text-center font-medium">
                        {sync24hResult.skippedCount > 0
                          ? "Your recent accepted submissions are already synced."
                          : "No accepted submissions found in the last 24 hours."}
                      </p>
                    )}
                    {sync24hResult.failedTitles.length > 0 && (
                      <p className="text-destructive" role="alert">
                        Could not sync {sync24hResult.failedTitles.join(", ")}. Try syncing again.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Tab 3: Paste-Based Import */}
        {tab === "paste" && (
          <div className="space-y-3.5 py-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-foreground">Export and Paste Solved Problems</p>
              <p className="text-xs text-secondary">
                Run this lightweight script in your DevTools console while logged into leetcode.com.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <FileCode className="h-3.5 w-3.5 text-accent-orange" /> Console Script
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopyScript}
                  className="h-8 text-xs gap-1.5 rounded-lg bg-card border-border/70 font-medium"
                >
                  {hasCopiedScript ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#2D6A1E]" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-secondary" /> Copy Script
                    </>
                  )}
                </Button>
              </div>

              <div className="rounded-lg border border-[#223528] bg-[#14221A] text-[#E8F0DF] p-3 font-mono text-xs overflow-x-auto max-w-full max-h-24">
                <pre translate="no" tabIndex={0} className="whitespace-pre-wrap [overflow-wrap:anywhere]">{CONSOLE_IMPORT_SCRIPT}</pre>
              </div>

              <div className="flex items-start gap-2 rounded-lg bg-tint/80 border border-border/50 p-2.5 text-xs text-secondary leading-relaxed">
                <Info className="h-4 w-4 shrink-0 text-accent-orange mt-0.5" />
                <span>
                  It runs in your own browser on <strong>leetcode.com</strong> and sends nothing to this app until you paste the result.
                </span>
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <label htmlFor="modal-paste-area" className="text-xs font-semibold text-foreground">
                Paste JSON Output
              </label>
              <Textarea
                name="leetcode-export-json"
                autoComplete="off"
                spellCheck={false}
                translate="no"
                id="modal-paste-area"
                  aria-invalid={Boolean(previewError)}
                  aria-describedby={previewError ? "leetcode-paste-error" : undefined}
                placeholder={`{\n  "version": 1,\n  "problems": [...] \n}`}
                rows={6}
                value={pastedJson}
                onChange={(e) => {
                  setPastedJson(e.target.value);
                  setPreview(null);
                  setPreviewError(null);
                  setConfirmSuccess(null);
                }}
                className="font-mono text-xs bg-tint/50 border border-border/60 rounded-lg p-3 min-h-36 md:min-h-48 focus-visible:border-foreground/60"
              />
            </div>

            {previewError && (
              <div id="leetcode-paste-error" role="alert" className="flex items-center gap-2 rounded-lg bg-[#FFDDD8] border border-[#B42318]/20 p-3 text-xs font-semibold text-[#B42318]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{previewError}</span>
              </div>
            )}

            {preview && (
              <div className="rounded-xl bg-tint/60 border border-border/70 p-3 space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-card border border-border/70 p-2 shadow-soft-sm">
                    <div className="font-bold text-[#2D6A1E] text-sm font-mono tabular-nums">{preview.newCount}</div>
                    <div className="text-[11px] text-secondary font-medium">New</div>
                  </div>
                  <div className="rounded-lg bg-card border border-border/70 p-2 shadow-soft-sm">
                    <div className="font-bold text-foreground text-sm font-mono tabular-nums">{preview.alreadyImportedCount}</div>
                    <div className="text-[11px] text-secondary font-medium">Tracked</div>
                  </div>
                  <div className="rounded-lg bg-card border border-border/70 p-2 shadow-soft-sm">
                    <div className="font-bold text-[#8F4A0B] text-sm font-mono tabular-nums">{preview.invalidCount}</div>
                    <div className="text-[11px] text-secondary font-medium">Invalid</div>
                  </div>
                </div>
              </div>
            )}

            {confirmError && (
              <div className="flex items-center gap-2 rounded-lg bg-[#FFDDD8] border border-[#B42318]/20 p-3 text-xs font-semibold text-[#B42318]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{confirmError}</span>
              </div>
            )}

            {confirmSuccess && (
              <div className="flex items-center gap-2 rounded-lg bg-[#D6EEC6] border border-[#2D6A1E]/20 p-3 text-xs font-semibold text-[#2D6A1E]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{confirmSuccess}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border/50">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePreviewPaste}
                disabled={isPreviewing}
                className="rounded-lg font-semibold text-xs h-9"
              >
                {isPreviewing ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Validating…</> : "Preview Import"}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleConfirmPaste}
                className="rounded-lg font-semibold text-xs shadow-sm h-9"
                disabled={isConfirming || !preview || preview.newCount === 0 || confirmSuccess !== null}
              >
                {isConfirming ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Importing…
                  </>
                ) : (
                  `Import ${preview?.newCount ?? 0} Problems`
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Tab 4: Import by Number */}
        {tab === "importNumber" && (
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-foreground">
                Import official LeetCode problems directly by question numbers.
              </p>
              <p className="text-xs text-secondary">
                Type one or more problem numbers separated by commas, spaces, or lines (e.g. 1, 15, 200).
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="question-num" className="text-xs font-semibold text-foreground">
                Problem Numbers
              </label>
              <div className="flex gap-2">
                <Input
                  name="problem-numbers"
                  autoComplete="off"
                  spellCheck={false}
                  translate="no"
                  id="question-num"
                  inputMode="text"
                  aria-invalid={Boolean(importNumberError)}
                  aria-describedby={importNumberError ? "leetcode-number-error" : undefined}
                  onKeyDown={(event) => { if (event.key === "Enter" && !isImportingNumbers) handleImportSubmit(); }}
                  type="text"
                  placeholder="e.g. 1, 15, 200…"
                  value={questionNumberInput}
                  onChange={(e) => setQuestionNumberInput(e.target.value)}
                  disabled={isImportingNumbers}
                  className="bg-tint/50 border border-border/60 rounded-lg h-9 text-xs focus-visible:border-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
                />
                {!isImportingNumbers ? (
                  <Button
                    type="button"
                    onClick={handleImportSubmit}
                    disabled={isImportingNumbers}
                    className="shrink-0 rounded-lg font-semibold text-xs shadow-sm h-9 focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {parsedNumbers.totalValid > 0
                      ? `Import ${parsedNumbers.totalValid} ${
                          parsedNumbers.totalValid === 1 ? "problem" : "problems"
                        }`
                      : "Import problems"}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCancelImport}
                    className="shrink-0 rounded-lg font-semibold text-xs h-9 border-border/80 hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Cancel
                  </Button>
                )}
              </div>

              {/* Live feedback under the input */}
              <div
                className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secondary mt-1"
                aria-live="polite"
              >
                {parsedNumbers.totalValid > 0 && (
                  <span className="font-semibold text-foreground">
                    {parsedNumbers.totalValid}{" "}
                    {parsedNumbers.totalValid === 1 ? "problem" : "problems"}
                  </span>
                )}
                {parsedNumbers.invalidTokens.length > 0 && (
                  <span className="text-secondary/80">
                    Ignored: {parsedNumbers.invalidTokens.join(", ")}
                  </span>
                )}
              </div>
            </div>

            {/* Importing Progress Indicator */}
            {isImportingNumbers && (
              <div
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-tint/60 border border-border/70"
                aria-live="polite"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-accent-orange motion-reduce:animate-none" />
                  <span>
                    Importing {importProgress?.current || 0} of {importProgress?.total || parsedNumbers.totalValid}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCancelImport}
                  className="h-7 text-xs font-semibold rounded-md border-border/80 hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Cancel
                </Button>
              </div>
            )}

            {importNumberError && (
              <div id="leetcode-number-error" className="flex items-center gap-2 rounded-lg bg-[#FFDDD8] border border-[#B42318]/20 p-3 text-xs font-semibold text-[#B42318]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{importNumberError}</span>
              </div>
            )}

            {/* Results list */}
            {numberImportResults.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-border/60">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  {summaryLine && (
                    <p className="text-xs font-semibold text-foreground">
                      {summaryLine}
                    </p>
                  )}
                  {failedCount > 0 && !isImportingNumbers && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRetryFailed}
                      className="h-7 text-xs font-semibold rounded-md border-border/80 hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <RefreshCw className="mr-1.5 h-3 w-3" /> Retry Failed Imports ({failedCount})
                    </Button>
                  )}
                </div>

                <div className="virtual-list max-h-60 overflow-y-auto overscroll-contain rounded-xl border border-border/70 divide-y divide-border/50 bg-card">
                  {numberImportResults.map((item) => (
                    <div
                      key={item.questionNumber}
                      className="flex items-center justify-between p-2.5 text-xs gap-3 hover:bg-tint/40 transition-colors motion-reduce:transition-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span translate="no" className="font-mono font-semibold tabular-nums text-foreground/80 shrink-0">
                          #{item.questionNumber}
                        </span>
                        <span className="font-medium text-foreground truncate">
                          {item.title ? (
                            item.shortCode ? (
                              <a
                                href={`/problems/${item.shortCode}`}
                                className="hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded"
                              >
                                {item.title}
                              </a>
                            ) : (
                              item.title
                            )
                          ) : (
                            `Problem #${item.questionNumber}`
                          )}
                        </span>
                        {item.difficulty && (
                          <Badge
                            variant={
                              item.difficulty === "EASY"
                                ? "easy"
                                : item.difficulty === "MEDIUM"
                                ? "medium"
                                : "hard"
                            }
                            className="text-[10px] uppercase font-bold shrink-0"
                          >
                            {item.difficulty}
                          </Badge>
                        )}
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {item.outcome === "IMPORTED" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#D6EEC6] text-[#2D6A1E] border border-[#2D6A1E]/30">
                            Imported
                          </span>
                        )}
                        {item.outcome === "ALREADY_TRACKED" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-tint text-foreground border border-border/70">
                            Already Tracked
                          </span>
                        )}
                        {item.outcome === "NOT_FOUND" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEEFC3] text-[#B54708] border border-[#B54708]/30">
                            Not Found
                          </span>
                        )}
                        {item.outcome === "PAID_ONLY" && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEEFC3] text-[#B54708] border border-[#B54708]/30">
                            Paid Only
                          </span>
                        )}
                        {item.outcome === "FAILED" && (
                          <div className="flex flex-col items-end">
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FFDDD8] text-[#B42318] border border-[#B42318]/30"
                              title={item.reason || "Failed"}
                            >
                              Failed
                            </span>
                            {item.reason && (
                              <span
                                className="text-[10px] text-[#B42318] max-w-[140px] [overflow-wrap:anywhere]"
                                title={item.reason}
                              >
                                {item.reason}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
