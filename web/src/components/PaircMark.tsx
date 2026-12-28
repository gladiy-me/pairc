import { PairLogo } from "./PairLogo";
export type MarkSurface = "light" | "dark";

export function PaircMark({
  size = 28,
  active = false,
  animate = false,
  join = false,
  className = "",
}: {
  size?: number;
  surface?: MarkSurface;
  active?: boolean;
  animate?: boolean;
  join?: boolean;
  className?: string;
}) {
  return (
    <span data-matched={active || undefined} className={className}>
      <PairLogo markOnly size={size} animate={animate || join} />
    </span>
  );
}
export function PaircWordmark({
  size = 26,
  surface = "light",
  animate = false,
}: {
  size?: number;
  surface?: MarkSurface;
  animate?: boolean;
}) {
  return (
    <span style={{ color: surface === "dark" ? "#fafaf8" : "#141414" }}>
      <PairLogo size={size} animate={animate} />
    </span>
  );
}
export function EscrowLock({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="1.5" stroke="#4425d4" strokeWidth="1.5" />
      <path d="M8 11V8.2a4 4 0 0 1 8 0V11" stroke="#4425d4" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="15.4" r="1.1" fill="#4425d4" />
    </svg>
  );
}

export function ReputationNode({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" stroke="#0E6F4A" strokeWidth="1.5" />
      <path
        d="M12 3.5v3.2M12 17.3v3.2M3.5 12h3.2M17.3 12h3.2"
        stroke="#0E6F4A"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="8.2" stroke="#C8C2B6" strokeWidth="1.25" />
    </svg>
  );
}
