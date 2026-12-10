// =============================================================================
// Code Editor & Submission Component
// =============================================================================

"use client";

import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { usePreferredLanguage } from "@/lib/use-preferred-language";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SUPPORTED_LANGUAGES, type CreateSubmissionInput } from "@/lib/validators/submission";
import { Loader2, Send, CheckCircle2, RotateCcw } from "lucide-react";

const languageOptions = SUPPORTED_LANGUAGES.map((value) => ({
  value,
  label: value === "csharp" ? "C#" : value.toUpperCase(),
}));

const STARTER_CODE: Record<string, string> = {
  python: `class Solution:
    def solve(self, nums: list[int]) -> int:
        # Write your solution here
        pass
`,
  typescript: `function solve(nums: number[]): number {
    // Write your solution here
    return 0;
}
`,
  javascript: `function solve(nums) {
    // Write your solution here
    return 0;
}
`,
  cpp: `#include <vector>
using namespace std;

class Solution {
public:
    int solve(vector<int>& nums) {
        // Write your solution here
        return 0;
    }
};
`,
  java: `class Solution {
    public int solve(int[] nums) {
        // Write your solution here
        return 0;
    }
}
`,
  go: `package main

func solve(nums []int) int {
    // Write your solution here
    return 0
}
`,
  rust: `impl Solution {
    pub fn solve(nums: Vec<i32>) -> i32 {
        // Write your solution here
        0
    }
}
`,
  csharp: `public class Solution {
    public int Solve(int[] nums) {
        // Write your solution here
        return 0;
    }
}
`,
};

interface CodeEditorProps {
  problemId: string;
  onSubmissionCreated?: () => void;
}

export function CodeEditor({ problemId, onSubmissionCreated }: CodeEditorProps) {
  const { preferredLanguage, saveLanguage, saveFailed } = usePreferredLanguage();
  const [selectedLanguage, setSelectedLanguage] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const language = selectedLanguage ?? preferredLanguage ?? "python";
  const code = draft ?? STARTER_CODE[language];
  const [runtime, setRuntime] = useState<string>("");
  const [memory, setMemory] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [markStatus, setMarkStatus] = useState<"ATTEMPTED" | "SOLVED" | "REVISIT">("SOLVED");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastSavedCode, setLastSavedCode] = useState("");
  useUnsavedChanges(!isSubmitting && (Boolean(runtime || memory || notes) ||
    Boolean(code.trim() && code !== STARTER_CODE[language] && code !== lastSavedCode)));

  function handleLanguageChange(newLang: string | null) {
    if (!newLang) return;
    setSelectedLanguage(newLang);
    saveLanguage(newLang);
    // If the code is currently blank or matching another starter template, replace with the new template
    const isDefaultTemplate = Object.values(STARTER_CODE).some(
      (starter) => starter.trim() === code.trim()
    );
    if (!code.trim() || isDefaultTemplate) {
      setDraft(null);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Leave Tab and Shift+Tab available for keyboard navigation.
    if (e.code === "BracketRight" && e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;

      const updated = code.substring(0, start) + "    " + code.substring(end);
      setSelectedLanguage(language);
      setDraft(updated);

      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 4;
      });
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!code.trim()) {
      setError("Enter your solution code before submitting.");
      form.querySelector("textarea")?.focus();
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMsg(null);

    const payload: CreateSubmissionInput = {
      language,
      code,
      runtime: runtime.trim() || undefined,
      memory: memory.trim() || undefined,
      notes: notes.trim() || undefined,
      markStatus,
    };

    try {
      const res = await fetch(`/api/problems/${problemId}/submissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "The solution could not be saved. Check your code and try again.");
      }

      setLastSavedCode(code);
      setSuccessMsg("Submission recorded.");
      setRuntime("");
      setMemory("");
      setNotes("");
      if (onSubmissionCreated) {
        onSubmissionCreated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "The submission could not be saved. Try again.");
      form.querySelector("textarea")?.focus();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
      <CardHeader className="flex flex-row items-center justify-between pb-2.5 p-0">
        <CardTitle className="text-sm font-bold text-foreground">Record Solution</CardTitle>
        <div className="flex items-center gap-2">
          <Select items={languageOptions} value={language} onValueChange={handleLanguageChange}>
            <SelectTrigger aria-label="Language" className="w-[130px] text-xs h-8 bg-tint/60 border border-border/70 rounded-lg">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {languageOptions.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (code === (STARTER_CODE[language] || "") || window.confirm("Replace your code with the starter template?")) {
                setDraft(null);
              }
            }}
            aria-label="Reset to Starter Template"
            className="rounded-lg h-8 w-8 p-0 text-secondary hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0 pt-3">
        <form onSubmit={handleSubmit} className="space-y-3.5">
        {saveFailed && <p role="status" className="text-xs text-secondary">Couldn’t save your language preference.</p>}
        {error && (
          <div className="rounded-lg bg-btn-destructive-bg p-2.5 text-xs font-semibold text-btn-destructive-text">
            {error}
          </div>
        )}
        <div role="status" className={successMsg ? "flex items-center gap-2 rounded-lg bg-badge-solved-bg p-2.5 text-xs font-semibold text-badge-solved-text" : "sr-only"}>
          {successMsg && <CheckCircle2 className="h-4 w-4" />}
          {successMsg}
        </div>

        {/* Code Editor */}
        <div className="relative rounded-lg border border-border bg-code-bg overflow-hidden focus-within:ring-2 focus-within:ring-ring/40">
          <Textarea
            name="solution-code"
            autoComplete="off"
            translate="no"
            aria-label="Solution Code"
            aria-describedby="solution-keyboard-help"
            value={code}
            onChange={(e) => {
              setSelectedLanguage(language);
              setDraft(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            rows={14}
            className="border-0 bg-transparent font-mono text-xs text-code-text placeholder:text-code-line leading-relaxed focus-visible:ring-0 resize-y p-3.5"
            placeholder="Write your solution here…"
            spellCheck={false}
          />
        </div>
        <p id="solution-keyboard-help" className="text-xs text-secondary">
          Press Ctrl&nbsp;+&nbsp;] to indent. Tab moves to the next field.
        </p>

        {/* Submission Metadata */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="runtime" className="text-xs font-semibold text-secondary">
              Runtime (optional)
            </Label>
            <Input
              name="runtime"
              autoComplete="off"
              id="runtime"
              placeholder="e.g. 48 ms…"
              value={runtime}
              onChange={(e) => setRuntime(e.target.value)}
              className="text-xs h-8 bg-tint/60 border border-border/70 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="memory" className="text-xs font-semibold text-secondary">
              Memory (optional)
            </Label>
            <Input
              name="memory"
              autoComplete="off"
              id="memory"
              placeholder="e.g. 17.2 MB…"
              value={memory}
              onChange={(e) => setMemory(e.target.value)}
              className="text-xs h-8 bg-tint/60 border border-border/70 rounded-lg font-mono tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="status" className="text-xs font-semibold text-secondary">
              Update Status
            </Label>
            <Select
              value={markStatus}
              onValueChange={(v) => {
                if (v) setMarkStatus(v as "ATTEMPTED" | "SOLVED" | "REVISIT");
              }}
            >
              <SelectTrigger id="status" className="text-xs h-8 bg-tint/60 border border-border/70 rounded-lg">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="SOLVED">Mark as Solved</SelectItem>
                <SelectItem value="ATTEMPTED">Mark as Attempted</SelectItem>
                <SelectItem value="REVISIT">Mark for Revisit</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="sub-notes" className="text-xs font-semibold text-secondary">
            Submission Notes
          </Label>
          <Input
            name="submission-notes"
            autoComplete="off"
            id="sub-notes"
            placeholder="Key insights, time/space complexity O(n), edge cases…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="text-xs h-8 bg-tint/60 border border-border/70 rounded-lg"
          />
        </div>

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            disabled={isSubmitting}
            size="sm"
            className="rounded-lg h-9 font-semibold text-xs"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting…
              </>
            ) : (
              <>
                <Send className="mr-2 h-3.5 w-3.5" />
                Record Submission
              </>
            )}
          </Button>
        </div>
        </form>
      </CardContent>
    </Card>
  );
}
