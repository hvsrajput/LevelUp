// =============================================================================
// Read-Only Code Viewer Component with Language Label & Copy Button
// =============================================================================

"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy, Check } from "lucide-react";

interface CodeViewerProps {
  label: string;
  code: string;
  language: string;
  runtime?: string | null;
  memory?: string | null;
  notes?: string | null;
}

export function CodeViewer({
  label,
  code,
  language,
  runtime,
  memory,
  notes,
}: CodeViewerProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  async function handleCopy() {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError("Could not copy the code. Select and copy it manually.");
    }
  }

  // Split lines for clean line numbering
  const lines = code.split("\n");

  return (
    <div className="overflow-hidden rounded-lg border border-[#223528] bg-[#14221A] text-[#E8F0DF]">
      {/* Header bar with language label and copy button */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#223528] bg-[#0E1912] px-3.5 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2 [overflow-wrap:anywhere]">
          <Badge
            variant="outline"
            className="border-transparent bg-[#1E2B1D] font-mono text-xs font-semibold text-[#FFD08C] rounded-md px-2 py-0.5"
          >
            <span translate="no">{language}</span>
          </Badge>
          {runtime && (
            <span className="font-mono text-xs tabular-nums text-[#8A977E]">
              Runtime: {runtime}
            </span>
          )}
          {memory && (
            <span className="font-mono text-xs tabular-nums text-[#8A977E]">
              Memory: {memory}
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className="h-7 gap-1.5 px-2 rounded-md text-xs text-[#A5B79C] hover:bg-[#1E2B1D] hover:text-[#FFFFFF]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#65C237]" />
              <span className="text-[#65C237]">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Code</span>
            </>
          )}
        </Button>
      </div>

      <span role="status" className="sr-only">{copied ? "Code copied." : ""}</span>
      {copyError && <p role="alert" className="p-3 text-xs">{copyError}</p>}
      {/* Read-only Code Body with Line Numbers */}
      <div tabIndex={0} role="region" aria-label={label} className="max-h-[500px] overflow-auto overscroll-contain p-4 font-mono text-xs leading-relaxed">
        <pre translate="no"><code className="code-lines">
            {lines.map((line, idx) => (
              <span key={idx} className="flex min-w-max hover:bg-[#1C2C20]/40">
                <span aria-hidden="true" className="w-8 shrink-0 select-none pr-4 text-right font-mono text-[11px] tabular-nums text-code-line">
                  {idx + 1}
                </span>
                <span className="whitespace-pre font-mono text-[#E8F0DF]">
                  {line || " "}
                </span>{"\n"}
              </span>
            ))}
        </code></pre>
      </div>

      {/* Optional Solution Notes */}
      {notes && (
        <div className="border-t border-[#223528] bg-[#0E1912]/80 px-4 py-2.5 text-xs text-[#8A977E] [overflow-wrap:anywhere]">
          <span className="font-bold text-[#E8F0DF]">Notes: </span>
          {notes}
        </div>
      )}
    </div>
  );
}
