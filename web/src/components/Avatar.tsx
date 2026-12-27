import { initials } from "@/lib/format";

const PERSONA: Record<string, string> = {
  "Maya Chen": "#1452C4",
  "Leo Park": "#C2410C",
  "Aisha Rahman": "#0E6F4A",
  "Diego Alvarez": "#8A4B08",
  "Priya Shah": "#123E6B",
  "Noah Kim": "#0F5C6B",
  "Elena Volkova": "#3F5C3A",
  "Sam Okonkwo": "#1F4E79",
  "Dev Viewer": "#123E6B",
};

const FALLBACK = ["#1452C4", "#C2410C", "#0E6F4A", "#8A4B08", "#123E6B", "#0F5C6B", "#9A3412", "#1F4E79"];

export function avatarColor(name: string): string {
  if (PERSONA[name]) return PERSONA[name];
  let hash = 0;
  for (const char of name) hash = (hash + char.charCodeAt(0) * 17) % FALLBACK.length;
  return FALLBACK[hash] ?? FALLBACK[0];
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const color = avatarColor(name);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-sans font-medium tracking-[-0.02em] text-white"
      style={{ width: size, height: size, background: color, fontSize: size < 32 ? 10 : 12 }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
