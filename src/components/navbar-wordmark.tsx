"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import VectorWordmark from "@/components/originkit/ui/vector-wordmark";

const animationQuery = "(prefers-reduced-motion: no-preference) and (any-hover: hover) and (any-pointer: fine)";

function subscribeToAnimationPreference(onChange: () => void) {
  const media = window.matchMedia(animationQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function canAnimate() {
  return window.matchMedia(animationQuery).matches;
}

export function NavbarWordmark() {
  const animate = useSyncExternalStore(subscribeToAnimationPreference, canAnimate, () => false);

  return (
    <Link
      href="/"
      aria-label="LevelUp"
      translate="no"
      className="relative flex h-10 w-30 shrink-0 items-center justify-center rounded-md text-xl font-extrabold tracking-tight text-white [&:has(canvas[width])>span]:invisible"
    >
      <span aria-hidden="true">LevelUp</span>
      {animate && (
        <div aria-hidden="true" className="absolute inset-0">
          <VectorWordmark
            text="LevelUp"
            background="transparent"
            textColor="#ffffff"
            shade="#ffffff"
            flat
            accent="rgba(255, 255, 255, 0)"
            font={{ fontFamily: "system-ui, sans-serif", fontSize: 236, fontWeight: 800, letterSpacing: "-0.04em" }}
            reach={14}
            speed={0}
            handles={{ labels: false, size: 3, spread: 13 }}
            style={{ minWidth: 0, minHeight: 0 }}
          />
        </div>
      )}
    </Link>
  );
}
