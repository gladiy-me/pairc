import { PaircMark, PaircWordmark, type MarkVariant } from "@/components/PaircMark";

const VARIANTS: { id: MarkVariant; name: string; note: string }[] = [
  {
    id: "bridge",
    name: "Bridged letterforms",
    note: "A p and a mirrored p, joined by one arc. This is the mark in the product.",
  },
  {
    id: "rings",
    name: "Two rings, one bridge",
    note: "Clear pair, weaker letterforms. Kept as a study.",
  },
  {
    id: "interlock",
    name: "Interlocking bowls",
    note: "Reads as overlap more than as two people. Kept as a study.",
  },
];

const SWATCHES = [
  ["Brand", "#1A4F8C", "Mark, wordmark, primary actions"],
  ["Stake", "#1452C4", "USDC locked, escrow"],
  ["Match", "#0E6F4A", "Mutual yes"],
  ["Live", "#C2410C", "Agent working, unread"],
  ["Bounty", "#8A4B08", "Open bounty amounts"],
] as const;

export default function BrandPage() {
  return (
    <div className="space-y-10">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brand">{"{ BRAND }"}</p>
        <h1 className="mt-2 font-serif text-[36px] tracking-[-0.015em]">Pairc mark studies</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-[1.55] text-ink-secondary">
          Two people, one arc. The product uses the bridged letterforms, in two colors and in one color.
        </p>
      </header>

      <section className="grid gap-4 lg:grid-cols-3">
        {VARIANTS.map((variant) => (
          <article key={variant.id} className="rounded-xl border border-border-subtle bg-surface p-5 shadow-card">
            <div className="flex items-end gap-4">
              <PaircMark size={64} variant={variant.id} />
              <PaircMark size={32} variant={variant.id} />
              <PaircMark size={16} variant={variant.id} />
            </div>
            <h2 className="mt-4 text-[16px] font-medium">{variant.name}</h2>
            <p className="mt-1 text-[13px] leading-[1.45] text-ink-secondary">{variant.note}</p>
            <div className="mt-4 flex items-center gap-4 rounded-md bg-canvas px-3 py-3">
              <PaircMark size={32} variant={variant.id} tone="mono" />
              <span className="text-[13px] text-ink-muted">One color</span>
            </div>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-border-subtle bg-surface p-6 shadow-card">
        <h2 className="text-[16px] font-medium">Lockup</h2>
        <div className="mt-4 flex flex-wrap items-center gap-8">
          <PaircWordmark size={32} />
          <PaircWordmark size={22} />
          <span className="rounded-md bg-brand px-4 py-3">
            <PaircWordmark size={28} tone="inverse" />
          </span>
        </div>
      </section>

      <section>
        <h2 className="text-[16px] font-medium">Color</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {SWATCHES.map(([name, hex, use]) => (
            <div key={name} className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
              <div className="h-16" style={{ background: hex }} />
              <div className="p-3">
                <p className="text-[14px] font-medium">{name}</p>
                <p className="font-mono text-[12px] text-ink-muted">{hex}</p>
                <p className="mt-1 text-[12px] text-ink-secondary">{use}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
