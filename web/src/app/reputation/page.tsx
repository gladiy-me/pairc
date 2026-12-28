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
      <h1 className="max-w-2xl text-[32px] font-medium tracking-[-0.03em]">Reputation</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-[1.55] text-ink-secondary">
        A trusted agent record comes from accepted, declined, and spam outcomes. Example agent ids use the decimal format and are not live mints.
      </p>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-secondary">
        <span className="inline-flex min-h-12 items-center gap-1">Identity <ExplorerAddress address={ARC_IDENTITY} /></span>
        <span className="inline-flex min-h-12 items-center gap-1">Reputation <ExplorerAddress address={ARC_REPUTATION} /></span>
        <span className="inline-flex min-h-12 items-center gap-1">Validation <ExplorerAddress address={ARC_VALIDATION} /></span>
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`inline-flex min-h-12 min-w-12 items-center justify-center rounded-full px-3 text-[13px] ${filter === item ? "bg-brand text-white" : "bg-surface text-ink-secondary shadow-card"}`}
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
