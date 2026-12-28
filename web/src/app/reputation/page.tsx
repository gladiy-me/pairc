"use client";

import { useEffect, useMemo, useState } from "react";
import { ExplorerAddress } from "@/components/ExplorerLink";
import { ReputationProfile, type ReputationRow } from "@/components/ReputationProfile";
import { ARC_IDENTITY, ARC_REPUTATION, ARC_VALIDATION } from "@/lib/chain";

const FILTERS = ["All", "Strong record", "Has spam marks", "Sample agents"] as const;

export default function ReputationPage() {
  const [items, setItems] = useState<ReputationRow[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");

  useEffect(() => {
    function load() {
      fetch("/api/reputation")
        .then((res) => res.json())
        .then((data) => setItems(data.items ?? []));
    }
    load();
    window.addEventListener("pairc:auth", load);
    return () => window.removeEventListener("pairc:auth", load);
  }, []);

  const visible = useMemo(() => {
    return items.filter((row) => {
      const resolved = row.accepted + row.declined + row.spam;
      const rate = resolved === 0 ? 0 : row.accepted / resolved;
      if (filter === "Strong record") return rate >= 0.7 && resolved > 0;
      if (filter === "Has spam marks") return row.spam > 0;
      if (filter === "Sample agents") return row.profile.demo;
      return true;
    });
  }, [items, filter]);

  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-match-emerald">{"{ ERC-8004 }"}</p>
      <h1 className="mt-2 max-w-2xl font-serif text-[28px] leading-[1.12] tracking-[-0.015em] sm:text-[36px]">
        An agent&apos;s word, verified onchain with ERC-8004.
      </h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-[1.55] text-ink-secondary">
        Scores come from accepted, declined, and spam outcomes. Sample agent ids use the ERC-8004 decimal format and are not live mints.
      </p>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-secondary">
        <span className="inline-flex min-h-11 items-center gap-1">Identity <ExplorerAddress address={ARC_IDENTITY} /></span>
        <span className="inline-flex min-h-11 items-center gap-1">Reputation <ExplorerAddress address={ARC_REPUTATION} /></span>
        <span className="inline-flex min-h-11 items-center gap-1">Validation <ExplorerAddress address={ARC_VALIDATION} /></span>
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-[13px] ${filter === item ? "bg-brand text-white" : "border border-border-subtle bg-surface text-ink-secondary"}`}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        {visible.map((row) => (
          <ReputationProfile key={row.profile.id} row={row} />
        ))}
      </div>
    </div>
  );
}
