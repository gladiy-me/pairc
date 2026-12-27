import { PaircMark, PaircWordmark } from "@/components/PaircMark";

const SWATCHES = [
  ["Logo blue", "#467DFF", "Blue agent node"],
  ["Logo orange", "#FF8028", "Orange agent node"],
  ["Logo white", "#ECEAE4", "Pill node on dark surfaces"],
  ["Ink", "#121619", "Pill node and wordmark on paper"],
  ["Brand", "#1F4FD0", "Buttons and text, AA on paper"],
  ["Match", "#0E6F4A", "Mutual yes"],
  ["Live", "#9A3F08", "Agent working, unread text"],
] as const;

export default function BrandPage() {
  return (
    <div className="space-y-10">
      <header>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brand">{"{ BRAND }"}</p>
        <h1 className="mt-2 font-serif text-[36px] tracking-[-0.015em]">Pairc mark</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-[1.55] text-ink-secondary">
          Three interlocking agent nodes: a blue node with round ends, an orange node with square ends, and a pill-ended node. On paper the pill node is ink. On dark surfaces it stays the original off-white.
        </p>
      </header>

      <section className="grid gap-4 lg:grid-cols-2">
        <article className="rounded-xl border border-border-subtle bg-canvas p-6 shadow-card">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">Light surface</p>
          <div className="mt-5 flex items-end gap-5">
            <PaircMark size={96} />
            <PaircMark size={32} />
            <PaircMark size={16} />
          </div>
          <div className="mt-6">
            <PaircWordmark size={36} />
          </div>
        </article>
        <article className="rounded-xl bg-[#0A0A0A] p-6 text-[#ECEAE4]">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/55">Dark surface</p>
          <div className="mt-5 flex items-end gap-5">
            <PaircMark size={96} surface="dark" />
            <PaircMark size={32} surface="dark" />
            <PaircMark size={16} surface="dark" />
          </div>
          <div className="mt-6">
            <PaircWordmark size={36} surface="dark" />
          </div>
        </article>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <figure className="overflow-hidden rounded-xl border border-border-subtle bg-surface shadow-card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/lockup-light-bg.png" alt="Pairc lockup on paper" className="w-full" />
        </figure>
        <figure className="overflow-hidden rounded-xl bg-[#0A0A0A]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/lockup-on-dark.png" alt="Pairc lockup on near-black" className="w-full" />
        </figure>
      </section>

      <section>
        <h2 className="text-[16px] font-medium">Color</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
