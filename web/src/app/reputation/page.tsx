"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";

type Row = {
  accepted: number;
  declined: number;
  spam: number;
  uniqueCounterparties: number;
  profile: { displayName: string; role: string; offer: string; demo: boolean; agentId: string };
};

export default function ReputationPage() {
  const { t } = useLocale();
  const [items, setItems] = useState<Row[]>([]);

  useEffect(() => {
    fetch("/api/reputation")
      .then((r) => r.json())
      .then((data) => setItems(data.items ?? []));
  }, []);

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">{t.repTitle}</h1>
      <p className="max-w-2xl text-sm text-white/60">{t.repHint}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((row) => {
          const resolved = row.accepted + row.declined + row.spam;
          const rate = resolved === 0 ? 0 : Math.round((row.accepted / resolved) * 100);
          return (
            <article key={row.profile.displayName + row.profile.agentId} className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
              <div className="flex items-center gap-2">
                <h2 className="font-medium">{row.profile.displayName}</h2>
                {row.profile.demo ? <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-100">{t.sample}</span> : null}
              </div>
              <p className="mt-1 text-xs text-white/50">{row.profile.role}</p>
              <p className="mt-2 text-sm text-white/70">{row.profile.offer}</p>
              <p className="mt-3 text-2xl font-semibold">{rate}%</p>
              <p className="text-xs text-white/50">
                {row.accepted} {t.accepted} · {row.declined} {t.declined} · {row.spam} {t.spamN} · {row.uniqueCounterparties} uniq
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
