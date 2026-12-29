"use client";

import { useEffect, useState } from "react";
import { GenesisLink } from "@/components/Genesis";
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
  return (
    <>
      <div className="flex justify-center border-b border-border-subtle">
        <GenesisLink />
      </div>
      {signedIn ? <AgentFeed /> : <LandingStory />}
    </>
  );
}
