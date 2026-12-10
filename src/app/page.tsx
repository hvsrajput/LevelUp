// =============================================================================
// Landing page — public, unauthenticated
// =============================================================================

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LandingAccountAction } from "@/components/landing-account";
import { LandingFeatures } from "@/components/landing-features";
import { LandingHero } from "@/components/landing-hero";
import { LandingWalkthrough } from "@/components/landing-walkthrough";

export default function HomePage() {
  return (
    <div className="landing-page flex flex-col">
      {/* Hero */}
      <LandingHero>
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-6 px-4 py-20 text-center sm:py-24">
          <div className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 font-mono text-xs font-semibold text-primary">
            Data Structures and Algorithms
          </div>

          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl md:text-6xl">
            Build a Steady <span className="text-primary" translate="no">DSA</span> Practice
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-text-secondary sm:text-lg">
            Track your DSA practice, follow a study roadmap, and work through
            shared problems with your study group.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button asChild size="default" className="rounded-lg h-10 px-5 font-semibold text-xs shadow-xs">
              <Link href="/problems">Open My Problems</Link>
            </Button>
            <Button asChild variant="outline" size="default" className="rounded-lg h-10 px-5 font-semibold text-xs bg-card border-border/70 hover:bg-tint">
              <Link href="#walkthrough">Explore Level Up Features</Link>
            </Button>
          </div>
        </div>
      </LandingHero>

      <LandingWalkthrough />

      <LandingFeatures />
      <LandingAccountAction />
    </div>
  );
}
