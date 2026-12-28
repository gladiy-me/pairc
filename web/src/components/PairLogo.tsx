"use client";
import { useId, useState } from "react";
import "./pair-logo.css";

export function PairLogo({
  size = 28,
  animate = true,
  markOnly = false,
}: {
  size?: number;
  animate?: boolean;
  markOnly?: boolean;
}) {
  const clip = useId();
  const [run, replay] = useState(0);
  return (
    <span
      className="pair-lockup"
      style={{ fontSize: size }}
      onPointerEnter={(e) => {
        if (animate && e.pointerType === "mouse") replay((n) => n + 1);
      }}
    >
      <svg key={run} aria-hidden="true" viewBox="0 0 120 100" className={animate ? "pair-meet" : undefined}>
        <g transform="translate(60 50) skewX(-19) translate(-60 -50)">
          <clipPath id={clip}>
            <rect className="pair-left" x="14" y="6" width="57" height="88" rx="28.5" />
          </clipPath>
          <rect className="pair-left" x="14" y="6" width="57" height="88" rx="28.5" fill="#00b6ea" />
          <rect className="pair-right" x="49" y="6" width="57" height="88" rx="28.5" fill="#fa337d" />
          <g clipPath={"url(#" + clip + ")"}>
            <rect className="pair-right" x="49" y="6" width="57" height="88" rx="28.5" fill="#4425d4" />
          </g>
        </g>
      </svg>
      {!markOnly && "pairc"}
    </span>
  );
}
