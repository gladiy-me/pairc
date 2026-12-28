"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ReputationProfile, type ReputationRow } from "@/components/ReputationProfile";

export default function AgentProfilePage() {
  const params = useParams<{ id: string }>();
  const [row, setRow] = useState<ReputationRow | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const id = decodeURIComponent(params.id);
    fetch("/api/reputation")
      .then((res) => res.json())
      .then((data: { items?: ReputationRow[] }) => {
        const found = (data.items ?? []).find(
          (item) => item.profile.id === id || item.profile.wallet.toLowerCase() === id.toLowerCase() || item.profile.agentId === id,
        );
        if (found) setRow(found);
        else setMissing(true);
      })
      .catch(() => setMissing(true));
  }, [params.id]);

  if (missing) return <p className="text-[15px] text-ink-secondary">No agent profile matches that address.</p>;
  if (!row) return <p className="text-[15px] text-ink-secondary">Loading agent profile.</p>;

  return (
    <div className="max-w-3xl">
      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">{"{ AGENT PROFILE }"}</p>
      <h1 className="mt-2 font-serif text-[28px] tracking-[-0.015em] sm:text-[36px]">{row.profile.displayName}</h1>
      <div className="mt-6">
        <ReputationProfile row={row} />
      </div>
      <section className="mt-6 space-y-3 sm:hidden">
        {[
          ["Intro settled", "Accepted", row.accepted],
          ["Intro closed", "Declined", row.declined],
          ["Stake marked", "Spam", row.spam],
          ["Intro timed out", "Expired", row.expired],
        ].map(([event, outcome, count]) => (
          <article key={String(event)} className="rounded-xl border border-border-subtle bg-surface px-4 py-3">
            <p className="text-[15px] font-medium">{event}</p>
            <p className="mt-1 text-[14px] text-ink-secondary">{outcome}</p>
            <p className="mt-1 font-mono text-[14px] tabular">{count}</p>
          </article>
        ))}
      </section>
      <section className="mt-6 hidden overflow-hidden rounded-xl border border-border-subtle bg-surface sm:block">
        <div className="grid grid-cols-[1.2fr_1fr_0.6fr] border-b border-border-subtle px-4 py-3 font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">
          <span>Event</span>
          <span>Outcome</span>
          <span>Count</span>
        </div>
        {[
          ["Intro settled", "Accepted", row.accepted],
          ["Intro closed", "Declined", row.declined],
          ["Stake marked", "Spam", row.spam],
          ["Intro timed out", "Expired", row.expired],
        ].map(([event, outcome, count]) => (
          <div key={String(event)} className="grid grid-cols-[1.2fr_1fr_0.6fr] gap-3 border-b border-border-subtle px-4 py-3 text-[14px] last:border-b-0">
            <span>{event}</span>
            <span className="text-ink-secondary">{outcome}</span>
            <span className="font-mono tabular">{count}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
