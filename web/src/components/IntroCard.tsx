"use client";

import { useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { SampleFace, SampleMatch } from "./Meeting";
import { PaircMark } from "@/components/PaircMark";
import { trustLine, whyYouFit } from "@/lib/introCopy";

export type IntroCardItem = {
  id: string;
  demo: boolean;
  role: string;
  offer: string;
  rationale: string;
  myStatus: string;
  theirStatus: string;
  displayName: string;
  contact: string | null;
  acceptedCount?: number;
  example?: boolean;
  demoExample?: boolean;
  keywordFallback?: boolean;
  onchainStatus?: string;
  onchainLabel?: string;
  lockHref?: string;
};

function cleanSentence(text: string): string {
  const cleaned = text.replace(/\.\.\.|…/g, "").replace(/\s+before\.$/i, ".").replace(/\s+\./g, ".").trim();
  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

export function IntroCard({
  item,
  onYes,
  onNotNow,
  onMore,
  busy = false,
  interactive = true,
}: {
  item: IntroCardItem;
  onYes?: () => void;
  onNotNow?: () => void;
  onMore?: () => void;
  busy?: boolean;
  interactive?: boolean;
}) {
  const reduce = useReducedMotion();
  const startX = useRef<number | null>(null);
  const [drag, setDrag] = useState(0);
  const mutual = item.myStatus === "accepted" && item.theirStatus === "accepted";
  const waiting = item.myStatus === "accepted" && item.theirStatus !== "accepted" && item.theirStatus !== "spam";
  const pending = item.myStatus === "pending";
  const [whyA, whyB] = whyYouFit(item.rationale, item.offer);

  function finishDrag(delta: number) {
    if (!pending || busy) {
      setDrag(0);
      return;
    }
    if (delta > 80) onYes?.();
    else if (delta < -80) onNotNow?.();
    setDrag(0);
  }

  return (
    <motion.article
      initial={reduce ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0, x: drag }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      onPointerDown={(event) => {
        if (!pending) return;
        startX.current = event.clientX;
      }}
      onPointerMove={(event) => {
        if (startX.current === null || !pending) return;
        setDrag(event.clientX - startX.current);
      }}
      onPointerUp={() => {
        if (startX.current === null) return;
        finishDrag(drag);
        startX.current = null;
      }}
      onPointerCancel={() => {
        startX.current = null;
        setDrag(0);
      }}
      className="relative touch-pan-y rounded-[28px] bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {item.example ? <SampleFace/> : <PaircMark size={32} active={mutual} join={mutual} />}
          <div>
            <p className="text-[13px] text-ink-muted">{item.example ? "Available next week" : item.role}</p>
            <h2 className="text-[24px] font-medium leading-tight tracking-[-0.03em] text-ink-primary sm:text-[28px]">
              {mutual ? item.displayName : item.example ? item.role : "Someone who fits"}
            </h2>
          </div>
        </div>
        {item.demoExample ? (
          <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-[12px] font-medium text-ink-secondary">Demo example</span>
        ) : !item.example && item.demo ? (
          <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-[12px] font-medium text-ink-secondary">Demo persona</span>
        ) : null}
      </div>

      <p className="mt-3 text-[14px] text-ink-secondary">{trustLine(item.acceptedCount)}</p>
      <p className="mt-4 text-[16px] leading-[1.5] text-ink-primary">{item.offer}</p>

      {mutual && item.example ? <SampleMatch /> : (
      <div className="mt-5">
        <p className="text-[13px] font-medium text-ink-muted">Why you fit</p>
        {item.keywordFallback ? (
          <p className="mt-2 text-[13px] font-medium text-ink-muted">Keyword match · model unavailable</p>
        ) : null}
        <p className="mt-2 text-[15px] leading-[1.5] text-ink-secondary">{cleanSentence(whyA)}</p>
        <p className="mt-2 text-[15px] leading-[1.5] text-ink-secondary">{cleanSentence(whyB)}</p>
      </div>
      )}

      {item.onchainStatus || item.onchainLabel ? (
        <p className="mt-4 rounded-2xl bg-arc-blue-tint px-4 py-3 text-[14px] font-medium text-arc-blue">
          Arc escrow · {item.onchainStatus || "linked"}
          {item.onchainLabel ? ` · ${item.onchainLabel}` : ""}
        </p>
      ) : null}

      {item.lockHref ? (
        <a
          href={item.lockHref}
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-5 text-[16px] font-medium text-white"
        >
          Lock deposit on Arc
        </a>
      ) : null}

      {waiting ? (
        <p className="mt-6 rounded-2xl bg-brand-tint px-4 py-3 text-[15px] font-medium text-brand">
          Waiting for them to say yes
        </p>
      ) : null}

      {mutual ? (
        <div role="status" className="match-reveal mt-4 rounded-2xl bg-live-tint px-4 py-3">
          <p className="text-[15px] font-medium text-ink-primary">You both said yes</p>
          <p className="mt-1 text-[15px] text-ink-secondary">{item.contact || "Contact unlocks here."}</p>
        </div>
      ) : null}

      {pending && interactive ? (
        <div className="mt-6 grid gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onYes}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-5 text-[16px] font-medium text-white hover:bg-brand-hover disabled:opacity-60"
          >
            Yes, introduce us
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onNotNow}
            className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-border-strong px-5 text-[16px] font-medium text-ink-primary disabled:opacity-60"
          >
            Not now
          </button>
          <p className="text-center text-[13px] text-ink-muted sm:hidden">Swipe right to say yes, left for not now.</p>
        </div>
      ) : null}

      {onMore ? (
        <button
          type="button"
          onClick={onMore}
          className="mt-3 inline-flex min-h-12 items-center text-[14px] font-medium text-ink-secondary"
        >
          More about this intro
        </button>
      ) : null}
    </motion.article>
  );
}
