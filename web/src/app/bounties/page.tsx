"use client";

import { useEffect, useState } from "react";
import { useCopy } from "@/components/LocaleProvider";

type Bounty = {
  id: string;
  brief: string;
  amountUsdc: string;
  status: string;
  needCommitment: string;
  demo: boolean;
};

export default function BountiesPage() {
  const t = useCopy();
  const [items, setItems] = useState<Bounty[]>([]);
  const [brief, setBrief] = useState("");
  const [amount, setAmount] = useState("25");
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/bounties");
    const data = await res.json();
    if (res.ok) setItems(data.items);
    else setError(data.error || "Could not load bounties.");
  }

  useEffect(() => {
    load();
  }, []);

  async function post() {
    const res = await fetch("/api/bounties", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brief, amountUsdc: amount }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || t.noProfile);
      return;
    }
    setBrief("");
    setError("");
    await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold">{t.bountyTitle}</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/60">{t.bountyHint}</p>
      </div>
      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
        <label className="block text-sm text-white/60">
          {t.bountyBrief}
          <textarea value={brief} onChange={(e) => setBrief(e.target.value)} className="mt-1 min-h-24 w-full rounded-2xl border border-white/10 bg-black/30 p-3 text-white outline-none" />
        </label>
        <label className="mt-3 block text-sm text-white/60">
          {t.bountyAmount}
          <input value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-2xl border border-white/10 bg-black/30 p-3 text-white outline-none" />
        </label>
        <button type="button" onClick={post} className="mt-4 rounded-full bg-[#3d8bfd] px-4 py-2 text-sm font-medium">
          {t.postBounty}
        </button>
        {error ? <p className="mt-2 text-sm text-red-300">{error}</p> : null}
      </section>
      <div className="space-y-3">
        {items.map((item) => (
          <article key={item.id} className="rounded-3xl border border-white/10 p-5">
            <div className="flex items-center gap-2">
              <p className="font-medium">{item.amountUsdc} USDC</p>
              {item.demo ? <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-100">{t.sample}</span> : null}
              <span className="text-xs text-white/45">{item.status}</span>
            </div>
            <p className="mt-2 text-sm text-white/75">{item.brief}</p>
            <p className="mt-2 font-mono text-[11px] text-white/35">{item.needCommitment.slice(0, 18)}…</p>
          </article>
        ))}
      </div>
    </div>
  );
}
