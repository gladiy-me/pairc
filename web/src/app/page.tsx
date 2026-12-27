"use client";

import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { useLocale } from "@/components/LocaleProvider";

type Me = {
  viewer: { name: string; simulated: boolean };
  profile: null | { displayName: string; role: string; offer: string; seek: string; contact: string };
  matcher: string;
};

export default function HomePage() {
  const { t, locale } = useLocale();
  const { address } = useAccount();
  const [me, setMe] = useState<Me | null>(null);
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [form, setForm] = useState({
    displayName: "",
    role: "",
    offer: "",
    seek: "",
    contact: "",
  });
  const [status, setStatus] = useState("");

  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then((data: Me) => {
        setMe(data);
        if (data.profile) {
          setForm({
            displayName: data.profile.displayName,
            role: data.profile.role,
            offer: data.profile.offer,
            seek: data.profile.seek,
            contact: data.profile.contact,
          });
        }
      })
      .catch(() => setStatus("error"));
  }, []);

  async function sendChat() {
    const res = await fetch("/api/agent/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, locale }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data.error || "error");
      return;
    }
    setReply(data.reply);
    setForm((prev) => ({
      ...prev,
      offer: data.draft.offer,
      seek: data.draft.seek,
      role: prev.role || data.draft.role,
      displayName: prev.displayName || me?.viewer.name || "",
    }));
  }

  async function save() {
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...form, locale, wallet: address ?? "" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data.error || "error");
      return;
    }
    setStatus(
      locale === "ru"
        ? `Профиль сохранён. Новых предложений: ${data.proposalsCreated}.`
        : `Profile saved. New proposals: ${data.proposalsCreated}.`,
    );
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <p className="text-sm uppercase tracking-[0.2em] text-[#7eb0ff]">Arc · USDC</p>
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">{t.tagline}</h1>
        <p className="max-w-2xl text-base text-white/70">{t.sub}</p>
        {me?.viewer.simulated ? <p className="text-xs text-white/50">{t.simulated}</p> : null}
        <p className="text-xs text-white/50">{me?.matcher === "llm" ? t.matcherLlm : t.matcherMock}</p>
      </section>

      <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
        <h2 className="text-xl font-medium">{t.startTitle}</h2>
        <p className="mt-1 text-sm text-white/60">{t.startHint}</p>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t.chatPlaceholder}
          className="mt-4 min-h-28 w-full rounded-2xl border border-white/10 bg-black/30 p-3 text-sm outline-none"
        />
        <button type="button" onClick={sendChat} className="mt-3 rounded-full bg-white px-4 py-2 text-sm font-medium text-black">
          {t.send}
        </button>
        {reply ? <p className="mt-3 text-sm text-[#b9d4ff]">{reply}</p> : null}
      </section>

      <section className="grid gap-3 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:grid-cols-2 sm:p-6">
        {(
          [
            ["displayName", t.name],
            ["role", t.role],
            ["offer", t.offer],
            ["seek", t.seek],
            ["contact", t.contact],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className={`text-sm ${key === "offer" || key === "seek" || key === "contact" ? "sm:col-span-2" : ""}`}>
            <span className="mb-1 block text-white/60">{label}</span>
            {key === "offer" || key === "seek" ? (
              <textarea
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="min-h-20 w-full rounded-2xl border border-white/10 bg-black/30 p-3 outline-none"
              />
            ) : (
              <input
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="w-full rounded-2xl border border-white/10 bg-black/30 p-3 outline-none"
              />
            )}
          </label>
        ))}
        <div className="sm:col-span-2">
          <button type="button" onClick={save} className="rounded-full bg-[#3d8bfd] px-4 py-2 text-sm font-medium">
            {t.save}
          </button>
          {status ? <p className="mt-3 text-sm text-white/70">{status}</p> : null}
          <p className="mt-3 text-xs text-white/45">{t.contracts}</p>
          <p className="mt-1 text-xs text-white/45">{t.stakeNote}</p>
        </div>
      </section>
    </div>
  );
}
