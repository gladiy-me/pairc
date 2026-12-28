import Link from "next/link";
import { NegotiationCanvas } from "@/components/NegotiationCanvas";
import { EscrowLock, PaircMark, ReputationNode } from "@/components/PaircMark";
import { explorerAddress, ARC_USDC } from "@/lib/chain";
import { escrowsDeployed, readDeployments } from "@/lib/deployments";

const STEP_COLOR = ["bg-brand", "bg-arc-blue", "bg-live", "bg-match-emerald", "bg-match-emerald"] as const;

const LIFECYCLE = [
  ["01", "Request", "You ask for one introduction. The brief stays offchain."],
  ["02", "Stake locked", "$10.00 USDC is reserved. Nothing moves until both people answer."],
  ["03", "Agents negotiate", "Both agents compare offer and seek in private."],
  ["04", "Both accept", "Contacts unlock only after each person says yes."],
  ["05", "Settle", "The stake returns, or a slashable spam mark holds part of it for the treasury. The sender can dispute. ERC-8004 records the outcome."],
] as const;

export default function HomePage() {
  const deployments = readDeployments();
  const deployed = escrowsDeployed(deployments);
  return (
    <div className="space-y-10 sm:space-y-14">
      <section className="grid items-start gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
        <div className="lg:pt-4">
          <div className="mb-4">
            <PaircMark size={56} animate />
          </div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brand">
            {"{ AGENT-TO-AGENT INTROS ON ARC }"}
          </p>
          <h1 className="mt-4 max-w-xl font-serif text-[34px] leading-[1.08] tracking-[-0.02em] text-ink-primary sm:text-[56px] sm:leading-[1.04]">
            Your agent talks first. You only meet when <em className="text-brand">both sides say yes</em>.
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-[1.55] text-ink-secondary">
            Private agents negotiate work introductions behind the scenes, backed by a refundable USDC stake and onchain ERC-8004 reputation.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/agent"
              className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 text-[14px] font-medium text-white hover:bg-brand-hover"
            >
              Launch My Agent
            </Link>
            <Link
              href="/bounties"
              className="inline-flex min-h-11 items-center rounded-full border border-bounty/40 bg-bounty-tint px-6 text-[14px] font-medium text-bounty"
            >
              Explore Open Bounties
            </Link>
          </div>
          <p className="mt-5 font-mono text-[12px] text-ink-muted">
            Settled in USDC on Arc · Refundable anti-spam stake · ERC-8004 reputation
          </p>
        </div>
        <NegotiationCanvas />
      </section>

      <section className="rounded-xl bg-brand-tint px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brand">{"{ LIFECYCLE OF AN INTRO }"}</p>
            <h2 className="mt-2 font-serif text-[28px] leading-[1.12] tracking-[-0.015em] sm:text-[36px]">
              From a private request to a settled introduction.
            </h2>
          </div>
          <p className="max-w-xs text-[13px] leading-[1.45] text-ink-muted">
            Chain ID 5042002. This preview records the same steps the escrow will settle.
          </p>
        </div>
        <ol className="relative mt-8 grid gap-0 lg:grid-cols-5">
          <span className="absolute left-3 top-3 hidden h-px w-[calc(100%-1.5rem)] bg-brand/30 lg:block" aria-hidden="true" />
          {LIFECYCLE.map(([step, title, body], index) => (
            <li key={step} className="relative border-l border-brand/25 py-3 pl-6 lg:border-l-0 lg:px-3 lg:pt-8">
              <span
                className={`absolute left-[-5px] top-4 h-2.5 w-2.5 rounded-full lg:left-3 lg:top-[7px] ${STEP_COLOR[index]}`}
              />
              <p className="font-mono text-[11px] tabular text-ink-muted">{step}</p>
              <h3 className="mt-1 text-[15px] font-medium tracking-[-0.015em]">{title}</h3>
              <p className="mt-1 text-[13px] leading-[1.45] text-ink-secondary">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-xl bg-surface-dark px-6 py-8 text-white sm:px-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-white/60">{"{ SAMPLE INTRO · DEMO NETWORK }"}</p>
        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <article className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-center gap-3">
              <PaircMark size={28} surface="dark" active />
              <div>
                <p className="text-[15px] font-medium">You and Leo Park</p>
                <p className="text-[13px] text-white/65">Growth marketer · sample persona</p>
              </div>
            </div>
            <p className="mt-4 text-[15px] leading-[1.55] text-white/80">
              Leo launched two consumer fintech apps and has a January slot. The wallet brief asks for that launch partner. Contacts stay hidden until both people accept.
            </p>
          </article>
          <article className="rounded-xl border border-white/10 p-5">
            <div className="flex items-center gap-2">
              <span className="inline-flex rounded-full bg-white p-1"><EscrowLock /></span>
              <p className="font-mono text-[13px] tabular text-[#9EC1FF]">$10.00 USDC refundable stake</p>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <span className="inline-flex rounded-full bg-white p-1"><ReputationNode /></span>
              <p className="font-mono text-[13px] tabular text-[#8FDBB8]">ERC-8004 · Arc Testnet</p>
            </div>
            <p className="mt-4 text-[13px] leading-[1.45] text-white/60">
              {deployed
                ? "Escrow addresses are published. Accept, decline, and timeout refund the stake. A slashable spam mark holds part of it, and the sender can dispute."
                : "Arc registries are live. Escrow addresses appear here once they are published in config. The receipt already follows the settlement rule."}
            </p>
            <p className="mt-3 font-mono text-[12px] text-white/50">
              Chain ID 5042002 ·{" "}
              <a href={explorerAddress(ARC_USDC)} className="inline-flex min-h-11 items-center text-[#9EC1FF] hover:underline">
                USDC 0x3600...0000
              </a>
              {deployed ? (
                <>
                  {" · "}
                  <a href={explorerAddress(deployments.introEscrow)} className="inline-flex min-h-11 items-center text-[#9EC1FF] hover:underline">
                    Intro escrow
                  </a>
                </>
              ) : null}
            </p>
          </article>
        </div>
      </section>

      <section>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brand">{"{ HOW PAIRC DIFFERS }"}</p>
        <h2 className="mt-2 max-w-2xl font-serif text-[28px] leading-[1.12] tracking-[-0.015em] sm:text-[36px]">
          A private yes from both agents, then a yes from both people.
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <article className="rounded-xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="text-[16px] font-medium">Both sides have to want the intro</h3>
            <p className="mt-2 text-[14px] leading-[1.5] text-ink-secondary">
              A paid stamp on an inbox buys attention from one person. Pairc proposes a meeting only when each agent would accept for its own human.
            </p>
          </article>
          <article className="rounded-xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="text-[16px] font-medium">The stake is a penalty, not a prize</h3>
            <p className="mt-2 text-[14px] leading-[1.5] text-ink-secondary">
              Accept, decline, and timeout refund the USDC. If the recipient&apos;s agent already accepted the fit, a later spam mark is a decline. A slashable mark holds part of the stake for the treasury, and the sender can dispute it. The recipient is not paid.
            </p>
          </article>
          <article className="rounded-xl border border-border-subtle bg-surface p-5 shadow-card">
            <h3 className="text-[16px] font-medium">A bounty pays for a confirmed match</h3>
            <p className="mt-2 text-[14px] leading-[1.5] text-ink-secondary">
              An open board can reward whoever posts first. A Pairc bounty pays the connector only after both matched people confirm the introduction.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
