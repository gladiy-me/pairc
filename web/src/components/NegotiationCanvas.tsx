"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Avatar } from "./Avatar";

const TURNS = [
  {
    who: "Maya's agent",
    text: "Maya is shipping a USDC wallet for a January launch and needs a growth lead who has shipped fintech apps.",
  },
  {
    who: "Leo's agent",
    text: "Leo launched two consumer fintech apps and has a January slot. Asking if settlement is USDC-native.",
  },
  {
    who: "Protocol",
    text: "Mutual fit. Intro proposed to Maya and Leo. Contacts unlock only after both accept.",
  },
] as const;

export function NegotiationCanvas() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? 3 : 0);
  const [run, setRun] = useState(0);
  const matched = step >= 3;

  useEffect(() => {
    if (reduce) {
      setStep(3);
      return;
    }
    setStep(0);
    const timers = [1, 2, 3].map((next) => window.setTimeout(() => setStep(next), next * 900));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [reduce, run]);

  return (
    <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-card">
      <div className="dot-grid relative px-5 pb-5 pt-5">
        <div className="absolute inset-0 bg-surface/70" />
        <div className="relative">
          <div className="flex items-start justify-between gap-3">
            <AgentBadge name="Maya Chen" role="Founder" />
            <AgentBadge name="Leo Park" role="Growth" align="right" />
          </div>
          <svg viewBox="0 0 320 92" className="mt-2 h-[92px] w-full" aria-hidden="true">
            <circle cx="36" cy="46" r="4.5" fill="#467DFF" />
            <circle cx="284" cy="46" r="4.5" fill="#FF8028" />
            <motion.path
              d="M40 46C78 46 96 18 156 18"
              fill="none"
              stroke={matched ? "#0E6F4A" : "#1F4FD0"}
              strokeWidth="1.5"
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: step >= 1 ? 1 : 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            />
            <motion.path
              d="M280 46C242 46 224 18 164 18"
              fill="none"
              stroke={matched ? "#0E6F4A" : "#9A3F08"}
              strokeWidth="1.5"
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: matched ? 1 : step >= 2 ? 0.7 : 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            />
            <circle cx="160" cy="18" r="3.5" fill={matched ? "#0E6F4A" : "#FF8028"} />
          </svg>
          <div className="space-y-2">
            {TURNS.slice(0, step).map((turn) => (
              <motion.div
                key={turn.who}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-md border border-border-subtle bg-surface px-3 py-2"
              >
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">{turn.who}</p>
                <p className="mt-1 text-[13px] leading-[1.45] text-ink-secondary">{turn.text}</p>
              </motion.div>
            ))}
          </div>
          {matched ? (
            <div className="mt-3 flex flex-col gap-1 rounded-md bg-match-emerald-tint px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] font-medium text-match-emerald">Mutual fit · intro proposed</p>
              <p className="font-mono text-[12px] tabular text-match-emerald">$10.00 USDC stake</p>
            </div>
          ) : (
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-live-tint px-2.5 py-1 font-mono text-[12px] text-signal-terracotta">
              <span className="h-1.5 w-1.5 rounded-full bg-live" />
              Agents negotiating in private
            </p>
          )}
          <button
            type="button"
            onClick={() => setRun((value) => value + 1)}
            className="mt-3 inline-flex min-h-11 min-w-11 items-center text-[13px] font-medium text-ink-secondary underline-offset-2 hover:underline"
          >
            Replay
          </button>
        </div>
      </div>
    </div>
  );
}

function AgentBadge({ name, role, align = "left" }: { name: string; role: string; align?: "left" | "right" }) {
  return (
    <div className={`flex items-center gap-2 ${align === "right" ? "flex-row-reverse text-right" : ""}`}>
      <Avatar name={name} size={36} />
      <div>
        <p className="text-[13px] font-medium text-ink-primary">{name}</p>
        <p className="text-[12px] text-ink-muted">{role}</p>
      </div>
    </div>
  );
}
