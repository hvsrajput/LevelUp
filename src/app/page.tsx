// =============================================================================
// Landing page — public, unauthenticated
// =============================================================================

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LandingHero } from "@/components/landing-hero";
import { LandingWalkthrough } from "@/components/landing-walkthrough";

export default function HomePage() {
  return (
    <div className="flex flex-col">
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

      {/* Features */}
      <section
        id="features"
        aria-labelledby="features-title"
        className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 px-4 py-12 sm:grid-cols-2 sm:gap-6 sm:py-16 lg:grid-cols-4"
      >
        <h2 id="features-title" className="sr-only">Level Up Features</h2>
        <FeatureCard
          title="Track Your Problems"
          description="Save solutions, test cases, and notes. Filter by difficulty, topic, or status, and sync accepted LeetCode submissions from the past 24 hours."
        />
        <FeatureCard
          title="Get Hints When You Need Them"
          description="Explore suggested topics, approaches, and hints based on common DSA patterns."
        />
        <FeatureCard
          title="Follow a Roadmap"
          description="Generate a study plan or build your own. New roadmap problems appear in My Problems as Unsolved so you can track them as you practice."
        />
        <FeatureCard
          title="Study Groups"
          description="Invite friends to a private group, add several problems at once, and see which members solved each one."
        />
      </section>
    </div>
  );
}

function FeatureCard({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="flex flex-col items-start gap-2.5 rounded-xl border border-border/70 bg-card p-5 text-left shadow-xs">
      <h3 className="text-base font-bold text-foreground tracking-tight">{title}</h3>
      <p className="text-xs text-secondary leading-relaxed">{description}</p>
    </div>
  );
}
