"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";

export function LandingAccountAction() {
  const { status } = useSession();
  const signedIn = status === "authenticated";

  return (
    <div className="landing-account-arc">
      {status === "loading" ? (
        <div aria-hidden="true" className="landing-account-button h-10 w-36 rounded-full bg-tint" />
      ) : (
        <Button asChild className="landing-account-button h-10 min-w-36 rounded-full font-bold">
          <Link href={signedIn ? "/problems" : "/auth/signin"}>
            {signedIn ? "My Problems" : "Sign In"}
          </Link>
        </Button>
      )}
    </div>
  );
}

export function LandingFeatureLabel({ title }: { title: string }) {
  const { status } = useSession();

  if (status !== "authenticated") return title;

  return (
    <Link
      href="/problems"
      aria-label={`${title} – open My Problems`}
      className="rounded-sm hover:underline hover:underline-offset-2"
    >
      {title} <span aria-hidden="true">→</span>
    </Link>
  );
}
