// =============================================================================
// Examples & Edge Cases Viewer Component (Read-Only)
// =============================================================================

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TestCaseItem {
  id: string;
  input: string;
  expectedOutput: string;
  explanation: string | null;
}

interface ExamplesViewerProps {
  testCases: TestCaseItem[];
}

export function ExamplesViewer({ testCases }: ExamplesViewerProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function handleCopy(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  if (testCases.length === 0) {
    return (
      <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
        <CardContent className="space-y-1 p-0 text-left">
          <p className="text-xs font-semibold text-secondary">
            No examples or edge cases recorded yet.
          </p>
          <p className="text-xs text-muted-foreground">
            Edit the problem to add sample inputs, expected outputs, and notes.
          </p>
        </CardContent>
      </Card>
    );
  }

  const activeItem = testCases[activeIdx] || testCases[0];

  return (
    <Card className="rounded-xl border border-border/70 bg-card p-4 sm:p-5">
      <CardHeader className="pb-2.5 p-0">
        <CardTitle className="text-sm font-bold text-foreground">
          Examples &amp; edge cases ({testCases.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3.5 p-0 pt-2.5">
        {/* Example Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-border/50 pb-2.5">
          {testCases.map((tc, idx) => (
            <Button
              key={tc.id || idx}
              type="button"
              variant={activeIdx === idx ? "secondary" : "ghost"}
              size="sm"
              onClick={() => setActiveIdx(idx)}
              className={cn(
                "text-xs rounded-lg font-semibold px-2.5 py-1 h-7",
                activeIdx === idx ? "bg-tint text-foreground border border-border/60" : ""
              )}
            >
              Example {idx + 1}
            </Button>
          ))}
        </div>

        {/* Selected Example Details */}
        <div className="space-y-3">
          {/* Input */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-secondary">Input</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleCopy(`input-${activeIdx}`, activeItem.input)}
                className="h-6 px-2 rounded-md text-xs text-secondary hover:text-foreground"
              >
                {copiedKey === `input-${activeIdx}` ? (
                  <Check className="h-3 w-3 text-badge-solved-text" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-tint/60 border border-border/50 p-2.5 font-mono text-xs text-foreground leading-relaxed tabular-nums">
              {activeItem.input}
            </pre>
          </div>

          {/* Expected Output */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-secondary">Expected Output</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleCopy(`output-${activeIdx}`, activeItem.expectedOutput)}
                className="h-6 px-2 rounded-md text-xs text-secondary hover:text-foreground"
              >
                {copiedKey === `output-${activeIdx}` ? (
                  <Check className="h-3 w-3 text-badge-solved-text" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-tint/60 border border-border/50 p-2.5 font-mono text-xs text-foreground leading-relaxed tabular-nums">
              {activeItem.expectedOutput}
            </pre>
          </div>

          {/* Optional Note */}
          {activeItem.explanation && (
            <div className="rounded-lg bg-tint/60 border border-border/50 p-2.5 text-xs text-secondary leading-relaxed">
              <span className="font-bold text-foreground">Note: </span>
              {activeItem.explanation}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// Backward-compatibility alias
export const TestCaseRunner = ExamplesViewer;
