export function PaircMark({
  size = 28,
  active = false,
  className = "",
}: {
  size?: number;
  active?: boolean;
  className?: string;
}) {
  const stroke = active ? "#0E6F4A" : "#121619";
  const dot = active ? "#0E6F4A" : "#B84020";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M5.5 23.5C5.5 14.2 10.4 8.2 15.2 7.2"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M26.5 23.5C26.5 14.2 21.6 8.2 16.8 7.2"
        stroke={stroke}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="16" cy="6.4" r="1.35" fill={dot} />
    </svg>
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
