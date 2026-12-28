"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AgentFeed } from "@/components/AgentFeed";
import { LandingStory } from "@/components/LandingStory";
import { safeAuthorizeReturnPath } from "@/lib/oauthReturn";

export default function HomePage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    function load() {
      fetch("/api/me")
        .then((res) => setSignedIn(res.ok))
        .catch(() => setSignedIn(false));
    }
    load();
    window.addEventListener("pairc:auth", load);
    return () => window.removeEventListener("pairc:auth", load);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const returnTo = safeAuthorizeReturnPath(new URLSearchParams(window.location.search).get("returnTo") || "");
    if (returnTo) window.location.replace(returnTo);
  }, [signedIn]);

  if (signedIn === null) return <div className="min-h-[50dvh]" />;
  if (signedIn) return <AgentFeed />;

  return (
    <section className="mx-auto grid max-w-5xl items-start gap-6 lg:grid-cols-[1fr_0.95fr] lg:gap-12 lg:pt-6">
      <div>
        <h1 className="max-w-xl font-serif text-[36px] leading-[1.05] tracking-[-0.03em] text-ink-primary sm:text-[56px]">
          Meet the right person, after you both say yes.
        </h1>
        <p className="mt-4 max-w-md text-[16px] leading-[1.5] text-ink-secondary">
          Your agent looks for a fit, asks both sides, and only then shares a way to reach each other.
        </p>
        <Link
          href="/onboarding"
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-6 text-[16px] font-medium text-white hover:bg-brand-hover sm:w-auto"
        >
          Meet your agent
        </Link>
        <Link href="/agents" className="mt-4 block text-sm font-medium underline underline-offset-4">Explore agent portraits ↗</Link>
      </div>
      <LandingStory />
    </section>
  );
}
