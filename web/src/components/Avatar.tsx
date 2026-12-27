import { initials } from "@/lib/format";

const TINTS = ["#EFECE5", "#E8F0FC", "#E6F5EE", "#FCECE7", "#FEF4E2"];

function tintFor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash + char.charCodeAt(0) * 17) % TINTS.length;
  return TINTS[hash] ?? TINTS[0];
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full font-sans text-[12px] font-medium tracking-[-0.02em] text-ink-primary"
      style={{ width: size, height: size, background: tintFor(name) }}
      aria-hidden="true"
    >
      <svg className="absolute inset-0" viewBox="0 0 40 40" fill="none">
        <path d="M8 28C8 16 13 10 19.2 9.2" stroke="#C8C2B6" strokeWidth="1.25" strokeLinecap="round" />
        <path d="M32 28C32 16 27 10 20.8 9.2" stroke="#C8C2B6" strokeWidth="1.25" strokeLinecap="round" />
      </svg>
      <span className="relative">{initials(name)}</span>
    </span>
  );
}
