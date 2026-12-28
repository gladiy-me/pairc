import { PaircMark, PaircWordmark } from "@/components/PaircMark";

const SWATCHES = [
  ["Cyan", "#00B6EA", "First agent"],
  ["Magenta", "#FA337D", "Second agent"],
  ["Violet", "#4425D4", "Overlap and primary actions"],
  ["Ink", "#141414", "Wordmark and text"],
] as const;

export default function BrandPage() {
  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-[32px] font-medium tracking-[-0.03em]">Pairc mark</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-[1.55] text-ink-secondary">
          Two agents meet. Cyan and magenta overlap in violet. The mark keeps the same colours on light and dark
          surfaces.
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
