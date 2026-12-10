import type { ReactNode } from "react";
import { LandingFeatureLabel } from "@/components/landing-account";

export function LandingFeatures() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 px-4 pb-14 pt-8 md:grid-cols-12 lg:px-6"
    >
      <h2 id="features-title" className="sr-only">Level Up Features</h2>
      <FeatureCard
        palette="problems"
        title="Track your problems"
        description="Keep your solutions, notes, and test cases together. Sync accepted LeetCode submissions from the past 24 hours."
        wide
      >
        <PreviewWindow title="LevelUp / Problems" className="left-[11%] top-7 w-[68%] -rotate-3" layer>
          <div className="p-3">
            <PreviewHeading>Practice Library</PreviewHeading>
            <PreviewRow>Arrays &amp; Hashing</PreviewRow>
            <PreviewRow>Binary Trees</PreviewRow>
          </div>
        </PreviewWindow>
        <PreviewWindow title="My Problems" className="left-[24%] top-12 w-[65%] rotate-2">
          <div className="grid grid-cols-[30%_minmax(0,1fr)]">
            <div className="space-y-2 bg-[var(--sample-layer)] p-2 text-[9px] text-[var(--sample-accent)] sm:p-3">
              <div className="font-semibold text-foreground">My Problems</div>
              <div>Roadmap</div>
              <div>Groups</div>
            </div>
            <div className="p-2.5 sm:p-3">
              <PreviewHeading detail="Problems · All statuses">Arrays &amp; Hashing</PreviewHeading>
              <PreviewRow status="Solved" highlighted>Two Sum</PreviewRow>
              <PreviewRow status="Unsolved">Group Anagrams</PreviewRow>
              <PreviewRow status="Revisit">Valid Anagram</PreviewRow>
            </div>
          </div>
        </PreviewWindow>
      </FeatureCard>

      <FeatureCard
        palette="hints"
        title="Get hints"
        description="When you’re stuck, explore a suggested topic, approach, or hint."
      >
        <PreviewWindow title="Two Sum · Python" className="left-[11%] top-4 w-[61%] -rotate-2" layer>
          <pre className="whitespace-pre-wrap p-3 font-mono text-[10px] leading-relaxed text-[var(--sample-accent)]">
            {"def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        need = target - n"}
          </pre>
        </PreviewWindow>
        <PreviewWindow title="Suggested approach" className="left-[36%] top-12 w-[58%] rotate-3">
          <div className="space-y-2 p-3">
            <PreviewHeading>Try a hash map</PreviewHeading>
            <p className="text-[10px] text-secondary">As you scan, look for the number you still need.</p>
            <PreviewRow status="Arrays & Hashing" highlighted />
          </div>
        </PreviewWindow>
      </FeatureCard>

      <FeatureCard
        palette="roadmap"
        title="Follow a roadmap"
        description="Build your own study plan or generate one. New roadmap questions land in My Problems as Unsolved."
      >
        <PreviewWindow title="Curriculum Schedule" className="left-[13%] top-4 w-[65%] -rotate-3" layer>
          <div className="p-3">
            <PreviewHeading detail="Week 5 · 2 of 3 days done">Binary Trees</PreviewHeading>
            <div className="mb-3 h-1 overflow-hidden rounded-full bg-progress-track">
              <div className="h-full w-2/3 rounded-full bg-[var(--sample-accent)]" />
            </div>
            <PreviewRow status="Done" highlighted>Tree Traversal</PreviewRow>
            <PreviewRow status="Done" highlighted>Maximum Depth</PreviewRow>
          </div>
        </PreviewWindow>
        <PreviewWindow title="Today’s Questions" className="left-[48%] top-12 w-[46%] rotate-4">
          <div className="p-3">
            <PreviewHeading detail="Binary Trees">Day 3</PreviewHeading>
            <PreviewRow status="Easy" highlighted>Same Tree</PreviewRow>
            <PreviewRow status="Easy" highlighted>Symmetric Tree</PreviewRow>
          </div>
        </PreviewWindow>
      </FeatureCard>

      <FeatureCard
        palette="groups"
        title="Study groups"
        description="Share problems with a private group and see who has solved each one."
        wide
      >
        <PreviewWindow title="Group members" className="left-[10%] top-7 w-[49%] -rotate-2" layer>
          <div className="flex gap-1.5 p-2.5">
            {["H", "M", "A"].map((initial) => (
              <span
                key={initial}
                className="grid size-4 place-items-center rounded-full bg-[var(--sample-heading)] text-[8px] font-semibold text-[var(--sample-accent)]"
              >
                {initial}
              </span>
            ))}
          </div>
        </PreviewWindow>
        <PreviewWindow title="Shared Problems" className="left-[17%] top-14 w-[76%] rotate-1">
          <div className="p-3">
            <PreviewHeading detail="4 members · 3 shared problems">Array Study Group</PreviewHeading>
            <PreviewRow status="Harsh, Meera" highlighted>Two Sum</PreviewRow>
            <PreviewRow status="Asha" highlighted>Valid Anagram</PreviewRow>
            <PreviewRow status="Nobody yet">Group Anagrams</PreviewRow>
          </div>
        </PreviewWindow>
      </FeatureCard>
    </section>
  );
}

function FeatureCard({
  palette,
  title,
  description,
  wide = false,
  children,
}: {
  palette: "problems" | "hints" | "roadmap" | "groups";
  title: string;
  description: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <article
      className={`flex min-h-[310px] min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card md:min-h-[340px] ${wide ? "md:col-span-7" : "md:col-span-5"}`}
    >
      <div className="px-5 pt-5">
        <h3 className="mb-2.5 inline-block rounded-full bg-accent px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary">
          <LandingFeatureLabel title={title} />
        </h3>
        <p className="max-w-[43ch] text-sm leading-snug text-text-secondary">{description}</p>
      </div>
      <div
        aria-hidden="true"
        data-palette={palette}
        className="landing-feature-art relative mt-3 min-h-48 flex-1 select-none overflow-hidden"
      >
        {children}
      </div>
    </article>
  );
}

function PreviewWindow({
  title,
  className,
  layer = false,
  children,
}: {
  title: string;
  className: string;
  layer?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`absolute min-h-48 overflow-hidden rounded-t-lg border border-[var(--sample-border)] shadow-lg shadow-black/60 ${layer ? "bg-[var(--sample-layer)]" : "bg-[var(--sample-surface)]"} ${className}`}>
      <div className="flex min-h-6 items-center gap-2 border-b border-[var(--sample-border)] bg-[var(--sample-heading)] px-2.5 text-[9px] font-bold text-[var(--sample-accent)]">
        <span className="shrink-0 tracking-[0.12em]">···</span>
        {title}
      </div>
      {children}
    </div>
  );
}

function PreviewHeading({ children, detail }: { children: ReactNode; detail?: string }) {
  return (
    <div className="mb-2 text-sm leading-tight font-bold tracking-tight text-foreground sm:text-base">
      {children}
      {detail && <span className="mt-1 block text-[9px] font-medium tracking-normal text-secondary">{detail}</span>}
    </div>
  );
}

function PreviewRow({
  children,
  status,
  highlighted = false,
}: {
  children?: ReactNode;
  status?: string;
  highlighted?: boolean;
}) {
  return (
    <div className="flex min-h-[22px] items-center justify-between gap-1 border-t border-border/70 py-1 text-[10px] leading-tight text-foreground">
      {children && <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>}
      {status && (
        <span className={`shrink-0 rounded px-1 text-[8px] font-semibold ${highlighted ? "bg-[var(--sample-chip)] text-[var(--sample-accent)]" : "bg-tint-muted text-secondary"}`}>
          {status}
        </span>
      )}
    </div>
  );
}
