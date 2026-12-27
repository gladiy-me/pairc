"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/LocaleProvider";

type Item = {
  id: string;
  demo: boolean;
  myStatus: string;
  theirStatus: string;
  myRationale: string;
  revealedContact: string | null;
  commitment: string;
  other: { displayName: string; role: string; offer: string; demo: boolean };
};

export default function InboxPage() {
  const { t, locale } = useLocale();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");

  async function load() {
    const res = await fetch("/api/inbox");
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "error");
      return;
    }
    setItems(data.items);
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(proposalId: string, decision: string) {
    await fetch("/api/inbox/respond", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ proposalId, decision }),
    });
    await load();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">{t.inboxTitle}</h1>
      <p className="text-sm text-white/60">{t.stakeNote}</p>
      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      {items && items.length === 0 ? <p className="text-white/60">{t.inboxEmpty}</p> : null}
      <div className="space-y-3">
        {items?.map((item) => (
          <article key={item.id} className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-medium">{item.other.displayName}</h2>
              <span className="text-xs text-white/50">{item.other.role}</span>
              {item.demo || item.other.demo ? (
                <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[11px] text-amber-100">{t.sample}</span>
              ) : null}
            </div>
            <p className="mt-2 text-sm text-white/75">{item.other.offer}</p>
            <p className="mt-2 text-sm text-[#b9d4ff]">{item.myRationale}</p>
            <p className="mt-2 font-mono text-[11px] text-white/35">{item.commitment.slice(0, 18)}…</p>
            {item.myStatus === "pending" ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => decide(item.id, "accepted")} className="rounded-full bg-[#3d8bfd] px-3 py-1.5 text-sm">
                  {t.accept}
                </button>
                <button type="button" onClick={() => decide(item.id, "declined")} className="rounded-full border border-white/15 px-3 py-1.5 text-sm">
                  {t.decline}
                </button>
                <button type="button" onClick={() => decide(item.id, "spam")} className="rounded-full border border-red-300/30 px-3 py-1.5 text-sm text-red-200">
                  {t.spam}
                </button>
              </div>
            ) : (
              <p className="mt-3 text-sm text-white/80">
                {item.myStatus === "accepted"
                  ? t.statusAccepted
                  : item.myStatus === "spam"
                    ? t.statusSpam
                    : item.myStatus === "declined"
                      ? t.statusDeclined
                      : t.statusPending}
                {item.myStatus === "accepted" && item.theirStatus !== "accepted" ? ` · ${t.pendingThem}` : ""}
              </p>
            )}
            {item.revealedContact ? (
              <p className="mt-3 text-sm text-emerald-200">
                {t.revealed} {item.revealedContact}
              </p>
            ) : null}
            {item.demo && item.myStatus === "accepted" && item.theirStatus === "pending" ? (
              <p className="mt-2 text-xs text-white/45">
                {locale === "ru"
                  ? "Демо-персона не нажимает кнопки сама. Контакт откроется, когда обе стороны в демо-данных уже согласились — для живого профиля вторая сторона должна принять."
                  : "A demo persona does not click for itself. Contact opens after both sides accept."}
              </p>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  );
}
