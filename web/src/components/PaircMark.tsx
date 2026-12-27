export type MarkVariant = "bridge" | "rings" | "interlock";
export type MarkTone = "brand" | "mono" | "inverse";

const TONES: Record<MarkTone, { left: string; right: string; bridge: string }> = {
  brand: { left: "#1452C4", right: "#C2410C", bridge: "#123E6B" },
  mono: { left: "#121619", right: "#121619", bridge: "#121619" },
  inverse: { left: "#F7F5F0", right: "#F4C7B0", bridge: "#F7F5F0" },
};

export function PaircMark({
  size = 28,
  active = false,
  variant = "bridge",
  tone = "brand",
  className = "",
}: {
  size?: number;
  active?: boolean;
  variant?: MarkVariant;
  tone?: MarkTone;
  className?: string;
}) {
  const colors = active
    ? { left: "#0E6F4A", right: "#0E6F4A", bridge: "#0E6F4A" }
    : TONES[tone];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {variant === "bridge" ? <BridgeMark colors={colors} /> : null}
      {variant === "rings" ? <RingsMark colors={colors} /> : null}
      {variant === "interlock" ? <InterlockMark colors={colors} /> : null}
    </svg>
  );
}

function BridgeMark({ colors }: { colors: { left: string; right: string; bridge: string } }) {
  return (
    <>
      <path d="M4.4 26.4V12.6" stroke={colors.left} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="9.5" cy="12.2" r="4.15" stroke={colors.left} strokeWidth="2.4" />
      <circle cx="22.5" cy="12.2" r="4.15" stroke={colors.right} strokeWidth="2.4" />
      <path d="M27.6 26.4V12.6" stroke={colors.right} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6.6 7.6C10.2 3.2 21.8 3.2 25.4 7.6" stroke={colors.bridge} strokeWidth="2.2" strokeLinecap="round" />
    </>
  );
}

function RingsMark({ colors }: { colors: { left: string; right: string; bridge: string } }) {
  return (
    <>
      <circle cx="11" cy="18" r="6.2" stroke={colors.left} strokeWidth="2.6" />
      <circle cx="21" cy="18" r="6.2" stroke={colors.right} strokeWidth="2.6" />
      <path d="M7 12.5C9.5 5.5 22.5 5.5 25 12.5" stroke={colors.bridge} strokeWidth="2.4" strokeLinecap="round" />
    </>
  );
}

function InterlockMark({ colors }: { colors: { left: string; right: string; bridge: string } }) {
  return (
    <>
      <circle cx="12.2" cy="16" r="7" stroke={colors.left} strokeWidth="2.6" />
      <circle cx="19.8" cy="16" r="7" stroke={colors.right} strokeWidth="2.6" />
      <path d="M12.2 9C14.5 4.8 17.5 4.8 19.8 9" stroke={colors.bridge} strokeWidth="2.2" strokeLinecap="round" />
    </>
  );
}

export function PaircWordmark({
  size = 26,
  tone = "brand",
}: {
  size?: number;
  tone?: MarkTone;
}) {
  return (
    <span className="flex items-center gap-2">
      <PaircMark size={size} tone={tone} />
      <span
        className={`text-[18px] font-semibold tracking-[-0.045em] ${tone === "inverse" ? "text-white" : "text-brand"}`}
      >
        pairc
      </span>
    </span>
  );
}

export function EscrowLock({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="1.5" stroke="#1452C4" strokeWidth="1.5" />
      <path d="M8 11V8.2a4 4 0 0 1 8 0V11" stroke="#1452C4" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="12" cy="15.4" r="1.1" fill="#1452C4" />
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
