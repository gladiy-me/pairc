import { MARK_BLUE, MARK_NODE, MARK_ORANGE, MARK_TRANSFORM, MARK_VIEWBOX } from "./markPaths";

export type MarkSurface = "light" | "dark";

export function PaircMark({
  size = 28,
  surface = "light",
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
  const node = surface === "dark" ? "#ECEAE4" : "#141414";
  return (
    <svg
      width={size}
      height={size}
      viewBox={MARK_VIEWBOX}
      fill="none"
      aria-hidden="true"
      data-matched={active ? "true" : undefined}
      className={`${animate ? "pairc-mark-animate" : ""} ${join ? "pairc-mark-join" : ""} ${className}`}
    >
      <g transform={MARK_TRANSFORM} fillRule="evenodd">
        <path className="pairc-node pairc-node-blue" fill="#467DFF" d={MARK_BLUE} />
        <path className="pairc-node pairc-node-orange" fill="#FF8028" d={MARK_ORANGE} />
        <path className="pairc-node pairc-node-white" fill={node} d={MARK_NODE} />
      </g>
    </svg>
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
    <span className="flex items-center gap-2">
      <PaircMark size={size} surface={surface} animate={animate} />
      <span
        className="pairc-wordmark"
        style={{
          color: surface === "dark" ? "#ECEAE4" : "#141414",
          fontSize: Math.round(size * 0.68),
        }}
      >
        pa
        <span className="pairc-i">
          ı
          <span className="pairc-tittle" aria-hidden="true">
            <i />
            <b />
          </span>
        </span>
        rc
      </span>
    </span>
  );
}

export function EscrowLock({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="1.5" stroke="#1F4FD0" strokeWidth="1.5" />
      <path d="M8 11V8.2a4 4 0 0 1 8 0V11" stroke="#1F4FD0" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="15.4" r="1.1" fill="#1F4FD0" />
    </svg>
  );
}

export function ReputationNode({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3.2" stroke="#0E6F4A" strokeWidth="1.5" />
      <path d="M12 3.5v3.2M12 17.3v3.2M3.5 12h3.2M17.3 12h3.2" stroke="#0E6F4A" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="12" r="8.2" stroke="#C8C2B6" strokeWidth="1.25" />
    </svg>
  );
}
