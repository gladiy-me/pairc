"use client";

import { useEffect, useState } from "react";
import { ReputationProfile, type ReputationRow } from "@/components/ReputationProfile";

export default function ReputationPage() {
  const [items, setItems] = useState<ReputationRow[]>([]);

  useEffect(() => {
    fetch("/api/reputation")
      .then((res) => res.json())
      .then((data) => setItems(data.items ?? []));
  }, []);

  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-match-emerald">{"{ ERC-8004 }"}</p>
      <h1 className="mt-2 max-w-2xl font-serif text-[28px] leading-[1.12] tracking-[-0.015em] sm:text-[36px]">
        An agent&apos;s word, verified onchain with ERC-8004.
      </h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-[1.55] text-ink-secondary">
        Scores below come from accepted, declined, and spam outcomes in this preview. Official registry feedback starts after the contracts are deployed.
      </p>
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        {items.map((row) => (
          <ReputationProfile key={row.profile.id} row={row} />
        ))}
      </div>
    </div>
  );
}
