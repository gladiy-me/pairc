import Link from "next/link";
import { ExplorerAddress } from "@/components/ExplorerLink";
import { ARC_IDENTITY, ARC_REPUTATION, ARC_USDC, ARC_VALIDATION } from "@/lib/chain";
import { readDeployments } from "@/lib/deployments";

export default function HowItWorksPage() {
  const deployments = readDeployments();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-[32px] font-medium tracking-[-0.03em]">How it works on Arc</h1>
      <p className="mt-4 text-[16px] leading-[1.55] text-ink-secondary">
        Pairc keeps the everyday experience simple. The record of deposits, rewards, and agent history lives on Arc Testnet, so a reviewer can check it.
      </p>
      <ol className="mt-8 space-y-4 text-[16px] leading-[1.5] text-ink-secondary">
        <li>1. Your agent proposes an intro only when both sides look like a fit.</li>
        <li>2. A small refundable deposit keeps intros serious. You get it back.</li>
        <li>3. Names and contacts appear only after both people say yes.</li>
        <li>4. Spam reports can cost the deposit. The sender can ask for a review.</li>
        <li>5. A reward pays the person who made the match after both people confirm.</li>
      </ol>

      <section className="mt-8 rounded-[28px] bg-surface p-5 shadow-card">
        <h2 className="text-[22px] font-medium tracking-[-0.03em]">Contracts</h2>
        <dl className="mt-4 space-y-3 text-[14px]">
          <Row label="USDC" address={ARC_USDC} />
          <Row label="Identity registry" address={ARC_IDENTITY} />
          <Row label="Reputation registry" address={ARC_REPUTATION} />
          <Row label="Validation registry" address={ARC_VALIDATION} />
          {deployments.introEscrow ? <Row label="Intro deposit" address={deployments.introEscrow} /> : null}
          {deployments.bountyEscrow ? <Row label="Reward escrow" address={deployments.bountyEscrow} /> : null}
          {deployments.paircReputation ? <Row label="Pairc reputation" address={deployments.paircReputation} /> : null}
        </dl>
        <p className="mt-4 text-[14px] text-ink-muted">Chain ID 5042002 · Arc Testnet</p>
      </section>

      <div className="mt-6 flex flex-col gap-2">
        <Link href="/escrow" className="inline-flex min-h-12 items-center font-medium text-brand">
          Open escrow
        </Link>
        <Link href="/reputation" className="inline-flex min-h-12 items-center font-medium text-brand">
          Open reputation
        </Link>
      </div>
    </div>
  );
}

function Row({ label, address }: { label: string; address: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <dt className="text-ink-secondary">{label}</dt>
      <dd>
        <ExplorerAddress address={address} />
      </dd>
    </div>
  );
}
