"use client";
import { useId, useState } from "react";
import "./pair-logo.css";

function PairMark({
  clipId,
  animate,
  className,
}: {
  clipId: string;
  animate: boolean;
  className: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 100"
      className={animate ? `${className} pair-meet` : className}
    >
      <g transform="translate(60 50) skewX(-19) translate(-60 -50)">
        <clipPath id={clipId}>
          <rect className="pair-left" x="14" y="6" width="57" height="88" rx="28.5" />
        </clipPath>
        <rect className="pair-left" x="14" y="6" width="57" height="88" rx="28.5" fill="#00b6ea" />
        <rect className="pair-right" x="49" y="6" width="57" height="88" rx="28.5" fill="#fa337d" />
        <g clipPath={"url(#" + clipId + ")"}>
          <rect className="pair-right" x="49" y="6" width="57" height="88" rx="28.5" fill="#4425d4" />
        </g>
      </g>
    </svg>
  );
}

export function PairLogo({
  size = 28,
  animate = true,
  markOnly = false,
}: {
  size?: number;
  animate?: boolean;
  markOnly?: boolean;
}) {
  const markClip = useId();
  const tittleClip = useId();
  const [run, replay] = useState(0);
  return (
    <span
      className="pair-lockup"
      style={{ fontSize: size }}
      onPointerEnter={(e) => {
        if (animate && e.pointerType === "mouse") replay((n) => n + 1);
      }}
    >
      <PairMark key={run} clipId={markClip} animate={animate} className="pair-mark" />
      {!markOnly && (
        <span className="pair-word" role="img" aria-label="pairc">
          <span aria-hidden="true">
            pa
            <span className="pair-i">
              <PairMark key={`tittle-${run}`} clipId={tittleClip} animate={animate} className="pair-tittle" />
              {/* U+0131 has no tittle, so a font dot cannot sit under the mark. */}
              <span className="pair-stem">{"\u0131"}</span>
            </span>
            rc
          </span>
        </span>
      )}
    </span>
  );
}
