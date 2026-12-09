// =============================================================================
// Navbar Streak Badge: Compact header indicator with loading & empty states
// =============================================================================

"use client";

import { formatDays } from "@/lib/display-format";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";

interface StreakData {
  current: number;
  atRisk: boolean;
  solvedToday: boolean;
}

export function NavbarStreakBadge() {
  const [streak, setStreak] = useState<StreakData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let ignore = false;
    const controller = new AbortController();
    const load = async () => {
      setIsLoading(true);
      setLoadError(false);
      return fetch("/api/streak", { signal: controller.signal })
      .then((res) => { if (!res.ok) throw new Error("Request failed"); return res.json(); })
      .then((data) => {
        if (!ignore && data?.streak) {
          setStreak({
            current: data.streak.current,
            atRisk: data.streak.atRisk,
            solvedToday: data.streak.solvedToday,
          });
        }
      })
      .catch(() => { if (!ignore) setLoadError(true); })
      .finally(() => {
        if (!ignore) setIsLoading(false);
      });
    };
    void load();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [retry]);

  if (loadError && !isLoading) {
    return <div className="space-y-2 rounded-lg border bg-card p-3 text-xs"><p role="alert">Practice Streak could not be loaded.</p><button className="rounded-sm font-semibold text-primary underline hover:text-foreground" type="button" onClick={() => setRetry((attempt) => attempt + 1)}>Retry Loading Practice Streak</button></div>;
  }

  if (isLoading) {
    return (
      <div
        className="flex h-7 items-center gap-1.5 rounded-full bg-tint px-3 py-1 text-xs motion-safe:animate-pulse"
        role="status"
      >
        <span className="sr-only">Loading practice streak…</span>
        <div className="h-3 w-3 rounded-full bg-tint-muted" />
        <div className="h-2.5 w-12 rounded bg-tint-muted" />
      </div>
    );
  }

  const current = streak?.current ?? 0;
  const atRisk = streak?.atRisk ?? false;

  return (
    <Link
      href="/problems"
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono tabular-nums text-[11px] font-bold tracking-wider uppercase transition-colors hover:opacity-90 motion-safe:active:scale-95 ${
        current > 0
          ? atRisk
            ? "bg-[#FFE5C4] text-[#8F4A0B] border border-[#8F4A0B]/30"
            : "bg-pill-streak-bg text-pill-streak-text shadow-2xs"
          : "bg-tint text-text-muted hover:text-foreground"
      }`}
      title={
        current > 0
          ? `${current} day practice streak${atRisk ? " (Solve today to keep alive!)" : ""}`
          : "0 day streak — solve a problem today to start your streak!"
      }
    >
      <Flame
        className={`h-3.5 w-3.5 ${
          current > 0 ? "fill-current text-current" : "text-text-muted"
        }`}
      />
      <span>{formatDays(current)} streak</span>
      {atRisk && <span className="sr-only">. Solve a problem today to keep your streak.</span>}
    </Link>
  );
}
