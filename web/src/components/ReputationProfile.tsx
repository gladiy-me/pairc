import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { ReputationNode } from "@/components/PaircMark";
import { ExplorerAddress } from "@/components/ExplorerLink";
import { OnchainStatus } from "@/components/OnchainStatus";
import { formatAgentId } from "@/lib/agentId";
import { acceptanceRate } from "@/lib/format";

export type ReputationRow = {
  accepted: number;
  declined: number;
  spam: number;
  expired: number;
  uniqueCounterparties: number;
  profile: {
    id: string;
    displayName: string;
    role: string;
    offer: string;
    demo: boolean;
    agentId: string;
    wallet?: string;
  };
  onchain?: {
    accepted: number;
    declined: number;
    spam: number;
    expired: number;
    txHash: string;
  } | null;
};

export function ReputationProfile({ row }: { row: ReputationRow }) {
  const rate = acceptanceRate(row.accepted, row.declined, row.spam);
  const resolved = row.accepted + row.declined + row.spam;
  const yesRate = resolved === 0 ? 0 : Math.round((row.accepted / resolved) * 100);
  const spamRate = resolved === 0 ? 0 : Math.round((row.spam / resolved) * 100);

  return (
    <article className="rounded-[28px] bg-surface p-5 shadow-card sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <Avatar name={row.profile.displayName} size={48} />
          <div>
            <h2 className="text-[18px] font-medium tracking-[-0.015em]">
              <Link href={`/agent/${encodeURIComponent(row.profile.id)}`} className="inline-flex min-h-12 items-center hover:underline">
                {row.profile.displayName}
              </Link>
            </h2>
            <p className="text-[13px] text-ink-muted">{row.profile.role}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-surface-subtle px-3 py-1 text-[12px] text-ink-secondary">
          <ReputationNode size={14} />
          <span>{row.accepted} successful intro{row.accepted === 1 ? "" : "s"}</span>
          <span className="font-mono tabular">{row.profile.agentId ? formatAgentId(row.profile.agentId) : "Unregistered"}</span>
        </div>
      </div>
      <p className="mt-4 text-[15px] leading-[1.55] text-ink-secondary">{row.profile.offer}</p>
      {row.profile.wallet ? (
        <p className="mt-2 text-[12px]"><ExplorerAddress address={row.profile.wallet} /></p>
      ) : null}
      {row.onchain ? (
        <p className="mt-2">
          <OnchainStatus
            label={`Onchain ${row.onchain.accepted} accepted · ${row.onchain.spam} spam`}
            txHash={row.onchain.txHash}
          />
        </p>
      ) : null}
      <dl className="mt-5 grid grid-cols-2 gap-3 border-y border-border-subtle py-4 sm:grid-cols-4">
        <Stat label="Acceptance" value={`${rate.toFixed(1)}%`} accent />
        <Stat label="Accepted" value={String(row.accepted)} />
        <Stat label="Declined" value={String(row.declined)} />
        <Stat label="Spam" value={String(row.spam)} />
      </dl>
      <div className="mt-4 space-y-3">
        <Meter label="Mutual yes rate" value={`${yesRate}%`} width={yesRate} />
        <div className="flex justify-between text-[13px]">
          <span className="text-ink-secondary">Unique counterparties</span>
          <span className="font-mono tabular text-ink-muted">{row.uniqueCounterparties}</span>
        </div>
        <Meter label="Spam marks" value={`${spamRate}%`} width={spamRate} />
      </div>
    </article>
  );
}

function Meter({ label, value, width }: { label: string; value: string; width: number }) {
  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <span className="text-ink-secondary">{label}</span>
        <span className="font-mono tabular text-ink-muted">{value}</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-surface-subtle">
        <div className={`h-1.5 rounded-full ${label === "Spam marks" ? "bg-signal-terracotta" : "bg-match-emerald"}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div>
      <dt className="text-[12px] text-ink-muted">{label}</dt>
      <dd className={`mt-1 font-mono text-[18px] font-medium tabular ${accent ? "text-match-emerald" : "text-ink-primary"}`}>{value}</dd>
    </div>
  );
}
