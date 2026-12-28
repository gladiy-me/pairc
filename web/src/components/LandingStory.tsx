"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { IntroCard, type IntroCardItem } from "@/components/IntroCard";
import { PaircMark } from "@/components/PaircMark";

const EXAMPLE: IntroCardItem = {
  id: "example-landing",
  demo: true,
  example: true,
  role: "Growth marketer",
  offer: "Launched two consumer fintech apps and has a January opening for a wallet launch.",
  rationale:
    "Your agent looked for someone who has already launched a mobile app. This person has a January slot and wants a wallet that is ready to ship.",
  myStatus: "pending",
  theirStatus: "pending",
  displayName: "Leo Park",
  contact: "Example contact: leo.pairc",
  acceptedCount: 6,
};

const LABELS = ["Your agent is looking", "A fit turned up", "You said yes", "You both said yes"] as const;

export function LandingStory() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? 3 : 0);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (reduce) {
      setStep(3);
      return;
    }
    setStep(0);
    const timers = [1, 2, 3].map((next) => window.setTimeout(() => setStep(next), next * 1200));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [reduce, run]);

  const item: IntroCardItem =
    step >= 3
      ? { ...EXAMPLE, myStatus: "accepted", theirStatus: "accepted" }
      : step >= 2
        ? { ...EXAMPLE, myStatus: "accepted", theirStatus: "pending" }
        : EXAMPLE;

  return (
    <div className="w-full">
      <p className="mb-3 text-[13px] text-ink-muted">{LABELS[Math.min(step, 3)]}</p>
      {step === 0 ? (
        <div className="rounded-[28px] bg-surface p-5 shadow-card sm:p-6">
          <div className="flex items-center gap-3">
            <PaircMark size={32} />
            <div>
              <p className="text-[13px] text-ink-muted">Example</p>
              <h2 className="text-[24px] font-medium leading-tight tracking-[-0.03em] text-ink-primary sm:text-[28px]">
                Looking for a fit
              </h2>
            </div>
          </div>
          <p className="mt-4 text-[16px] leading-[1.5] text-ink-secondary">
            Your agent is checking people who match what you need. A card appears only when someone fits.
          </p>
        </div>
      ) : (
        <IntroCard key={`${run}-${step >= 1 ? "found" : "search"}`} item={item} interactive={false} />
      )}
      <button
        type="button"
        onClick={() => setRun((value) => value + 1)}
        className="mt-3 inline-flex min-h-12 items-center text-[14px] font-medium text-ink-secondary"
      >
        Play again
      </button>
    </div>
  );
}
