"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";

export function LandingHero({ children }: { children: ReactNode }) {
  const grid = useRef<HTMLDivElement>(null);

  function moveReveal(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "touch" || !grid.current) return;

    const { left, top } = event.currentTarget.getBoundingClientRect();
    grid.current.style.setProperty("--grid-x", `${event.clientX - left}px`);
    grid.current.style.setProperty("--grid-y", `${event.clientY - top}px`);
    grid.current.dataset.active = "";
  }

  function hideReveal() {
    grid.current?.removeAttribute("data-active");
  }

  return (
    <section
      className="landing-hero"
      onPointerMove={moveReveal}
      onPointerLeave={hideReveal}
      onPointerCancel={hideReveal}
    >
      <div ref={grid} className="landing-hero-grid" aria-hidden="true" />
      {children}
    </section>
  );
}
