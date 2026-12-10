"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const features = [
  {
    id: "practice-roadmap",
    title: "Know what to practice",
    description: "Follow a roadmap or build your own. See what’s scheduled for today as soon as you open it.",
    preview: "Today’s Roadmap Questions",
    context: "Week 3 · Arrays and hashing",
    href: "/roadmap",
    link: "Explore Roadmap",
    rows: [
      ["Two Sum", "Solved", "solved"],
      ["Valid Anagram", "Unsolved", "secondary"],
      ["Group Anagrams", "Unsolved", "secondary"],
    ],
  },
  {
    id: "organize-problems",
    title: "Keep your solutions organized",
    description: "Save code, test cases, and notes. Use your tracker to find problems worth revisiting.",
    preview: "My Problems",
    context: "Personal tracker",
    href: "/problems",
    link: "Open My Problems",
    rows: [
      ["Two Sum", "Solved", "solved"],
      ["Binary Search", "Revisit", "secondary"],
      ["Merge Intervals", "Unsolved", "secondary"],
    ],
  },
  {
    id: "share-with-groups",
    title: "See who solved what",
    description: "Add problems to a private study group and see which members have solved each one.",
    preview: "Array Study Group",
    context: "Shared Problems · 4 members",
    href: "/groups",
    link: "Explore Groups",
    rows: [
      ["Two Sum", "Harsh, Meera", "solved"],
      ["Valid Anagram", "Asha", "solved"],
      ["Group Anagrams", "Nobody yet", "secondary"],
    ],
  },
] as const;

export function LandingWalkthrough() {
  const stack = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const panels = Array.from(stack.current?.querySelectorAll<HTMLElement>("article") ?? []);
    if (panels.length === 0) return;

    let frame = 0;
    function updateStep() {
      frame = 0;
      const readingLine = window.innerHeight * 0.46;
      let current = 0;
      panels.forEach((panel, index) => {
        if (panel.getBoundingClientRect().top <= readingLine) current = index;
      });
      setActive(current);
    }

    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(updateStep);
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute("data-revealed", "");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.15 });
    panels.forEach((panel) => observer.observe(panel));
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    scheduleUpdate();
    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <section id="walkthrough" aria-labelledby="walkthrough-title" className="mx-auto w-full max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16">
      <h2 id="walkthrough-title" className="mb-9 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
        From the next question to the next milestone.
      </h2>
      <div className="gap-8 border-b border-border pb-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,2.35fr)] lg:gap-14">
        <nav aria-label="Level Up walkthrough" className="hidden self-start md:sticky md:top-[clamp(5rem,24vh,15rem)] md:block">
          <ul className="space-y-4">
            {features.map((feature, index) => (
              <li key={feature.id}>
                <a
                  href={`#${feature.id}`}
                  aria-current={active === index ? "step" : undefined}
                  className={cn(
                    "block rounded-sm border-s-2 py-2 ps-4 text-base font-semibold hover:text-foreground",
                    active === index ? "border-primary text-foreground" : "border-transparent text-text-muted",
                  )}
                >
                  {feature.title}
                  {active === index && (
                    <span className="mt-1 block text-sm font-normal leading-relaxed text-text-secondary">
                      {feature.description}
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div ref={stack} className="grid min-w-0 gap-8 md:gap-14">
          {features.map((feature) => (
            <article key={feature.id} id={feature.id} className="landing-preview min-w-0 scroll-mt-2">
              <div className="mb-3 md:hidden">
                <h3 className="text-lg font-bold">{feature.title}</h3>
                <p className="mt-1 text-sm text-text-secondary">{feature.description}</p>
              </div>
              <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
                <div className="flex items-center justify-between gap-2 border-b border-border bg-tint/50 px-4 py-3 text-xs sm:px-5">
                  <span className="font-bold">Level Up</span>
                  <span className="text-text-muted">Feature preview</span>
                </div>
                <div className="p-4 sm:p-5">
                  <h3 className="text-lg font-bold md:text-xl">{feature.preview}</h3>
                  <p className="mt-0.5 text-xs text-text-secondary">{feature.context}</p>
                  <ul className="mt-4 divide-y divide-border border-y border-border">
                    {feature.rows.map(([problem, status, variant]) => (
                      <li key={problem} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <span className="min-w-0">{problem}</span>
                        <Badge variant={variant} className="shrink-0 rounded-md">
                          {status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                  <Link href={feature.href} className="mt-4 inline-block rounded-sm text-xs font-semibold underline underline-offset-4 hover:text-accent-orange">
                    {feature.link}
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
