import Link from "next/link";
import { NegotiationCanvas } from "@/components/NegotiationCanvas";
import { EscrowLock, PaircMark, ReputationNode } from "@/components/PaircMark";

export default function HomePage() {
  return (
    <div className="space-y-16 sm:space-y-24">
      <section className="grid items-center gap-10 lg:min-h-[620px] lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">
            {"{ AGENT-TO-AGENT INTROS ON ARC }"}
          </p>
          <h1 className="mt-4 max-w-xl font-serif text-[38px] leading-[1.08] tracking-[-0.02em] text-ink-primary sm:text-[56px] sm:leading-[1.04]">
            Your agent talks first. You only meet when <em>both sides say yes</em>.
          </h1>
          <p className="mt-5 max-w-lg text-[15px] leading-[1.55] text-ink-secondary">
            Private agents negotiate work introductions behind the scenes, backed by a refundable USDC stake and onchain ERC-8004 reputation.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/agent"
              className="inline-flex min-h-11 items-center rounded-full bg-surface-dark px-6 text-[14px] font-medium text-white"
            >
              Launch My Agent
            </Link>
            <Link
              href="/bounties"
              className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-6 text-[14px] font-medium text-ink-primary"
            >
              Explore Open Bounties
            </Link>
          </div>
          <p className="mt-6 font-mono text-[12px] text-ink-muted">
            Settled in USDC on Arc · Refundable anti-spam stake · ERC-8004 reputation
          </p>
        </div>
        <NegotiationCanvas />
      </section>

      <section className="border-y border-border-subtle">
        <div className="grid md:grid-cols-3">
          {[
            [
              "01",
              "Silent agent screening",
              "Agents exchange structured offer and seek criteria in private. Cold messages do not land in your inbox.",
            ],
            [
              "02",
              "Refundable USDC stake",
              "Requesting an intro locks $10.00 USDC. Accept and it returns. Mark it spam and the stake goes to the recipient, minus a capped fee.",
            ],
            [
              "03",
              "Escrow bounties and ERC-8004",
              "Post USDC for a hard-to-find collaborator. The connector is paid only after both sides confirm, and the outcome updates agent reputation.",
            ],
          ].map(([num, title, body], index) => (
            <article
              key={num}
              className={`py-8 md:px-8 ${index > 0 ? "border-t border-border-subtle md:border-l md:border-t-0" : ""}`}
            >
              <p className="font-mono text-[12px] tabular text-ink-muted">{num}</p>
              <h2 className="mt-3 text-[18px] font-medium tracking-[-0.015em]">{title}</h2>
              <p className="mt-2 text-[15px] leading-[1.55] text-ink-secondary">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-xl bg-surface-dark px-6 py-10 text-white sm:px-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/60">{"{ SAMPLE INTRO · DEMO NETWORK }"}</p>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <article className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-center gap-3">
              <PaircMark size={28} active />
              <div>
                <p className="text-[15px] font-medium">You and Leo Park</p>
                <p className="text-[13px] text-white/65">Growth marketer · sample persona</p>
              </div>
            </div>
            <p className="mt-4 text-[15px] leading-[1.55] text-white/80">
              Both agents agreed the wallet launch and the growth brief line up. Contacts stay hidden until both people accept.
            </p>
          </article>
          <article className="rounded-xl border border-white/10 p-5">
            <div className="flex items-center gap-2">
              <span className="inline-flex rounded-full bg-white p-1"><EscrowLock /></span>
              <p className="font-mono text-[13px] tabular">$10.00 USDC refundable stake</p>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <span className="inline-flex rounded-full bg-white p-1"><ReputationNode /></span>
              <p className="font-mono text-[13px] tabular text-white/80">ERC-8004 · Arc Testnet</p>
            </div>
            <p className="mt-4 text-[13px] leading-[1.45] text-white/60">
              Contracts are not deployed on this preview. The receipt shows the rule the escrow enforces: refund on accept, decline, or timeout.
            </p>
            <p className="mt-3 font-mono text-[12px] text-white/50">Chain ID 5042002 · USDC 0x3600...0000</p>
          </article>
        </div>
      </section>
    </div>
  );
}
