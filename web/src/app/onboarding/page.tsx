"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { WalletButton } from "@/components/WalletButton";

const ROLES = ["Founder", "Builder", "Growth", "Designer", "Auditor", "Investor"];

const QUESTIONS = [
  { key: "offer", prompt: "What are you building?", placeholder: "A mobile wallet for everyday payments." },
  { key: "seek", prompt: "Who do you want to meet?", placeholder: "A growth marketer who has launched mobile apps." },
  { key: "displayName", prompt: "What should I call you?", placeholder: "Your name" },
  { key: "contact", prompt: "How can someone reach you after you both say yes?", placeholder: "Email or handle" },
] as const;

type Draft = {
  offer: string;
  seek: string;
  displayName: string;
  contact: string;
  role: string;
};

const EMPTY: Draft = { offer: "", seek: "", displayName: "", contact: "", role: "Builder" };

const KEY = "pairc-onboarding-draft";
const LAST = QUESTIONS.length - 1;

function remember(draft: Draft, step: number) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...draft, step }));
  } catch {
    // When storage is blocked, the in-memory draft still works.
  }
}

function afterProfile() {
  return new URLSearchParams(location.search).get("from") === "genesis" ? "/genesis" : "/me";
}

export default function OnboardingPage() {
  const router = useRouter();
  const submitting = useRef(false);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [status, setStatus] = useState("");
  const [session, setSession] = useState<"checking" | "guest" | "member" | "error">("checking");
  const [viewer, setViewer] = useState("");
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      const restored = { ...EMPTY };
      for (const { key } of QUESTIONS) {
        if (typeof saved?.[key] === "string") restored[key] = saved[key];
      }
      if (ROLES.includes(saved?.role)) restored.role = saved.role;
      const missing = QUESTIONS.findIndex(q => !restored[q.key].trim());
      const available = missing < 0 ? LAST : missing;
      setDraft(restored);
      setStep(Number.isInteger(saved?.step) ? Math.min(available, Math.max(0, saved.step)) : available);
    } catch {
      // Ignore malformed drafts.
    }
  }, []);

  useEffect(() => {
    let current: AbortController | undefined;
    async function load() {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      setSession("checking");
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch("/api/me", { cache: "no-store", signal: controller.signal });
        if (current !== controller) return;
        if (res.status === 401) return setSession("guest");
        if (!res.ok) throw Error();
        const data = await res.json();
        if (current !== controller) return;
        if (data.profile?.offer && data.profile.seek) {
          router.replace(afterProfile());
          return;
        }
        setViewer(data.viewer?.name || "your account");
        setSession("member");
      } catch {
        if (current === controller) setSession("error");
      } finally {
        clearTimeout(timeout);
      }
    }
    void load();
    window.addEventListener("pairc:auth", load);
    return () => {
      current?.abort();
      current = undefined;
      window.removeEventListener("pairc:auth", load);
    };
  }, [router, retry]);

  const question = QUESTIONS[step];
  const value = draft[question.key];

  async function save(next: Draft) {
    if (submitting.current || session !== "member") return;
    submitting.current = true;
    setSaving(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next),
        signal: controller.signal,
      });
      if (res.status === 401) {
        setSession("guest");
        setStatus("Session expired. Sign in again to save your answers.");
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.profile) {
        setStatus(data.error || "Could not save your profile. Try again.");
        return;
      }
      try { window.sessionStorage.removeItem(KEY); } catch { /* Storage is optional. */ }
      router.replace(afterProfile());
    } catch {
      setStatus("Could not confirm the save. Check your connection and try again.");
    } finally {
      clearTimeout(timeout);
      submitting.current = false;
      setSaving(false);
    }
  }

  function advance() {
    if (!question) return;
    if (!value.trim() && question.key !== "contact") {
      setStatus("A short answer is enough.");
      return;
    }
    setStatus("");
    const next = { ...draft, [question.key]: value.trim() };
    setDraft(next);
    remember(next, Math.min(step + 1, LAST));
    const nextStep = step + 1;
    if (nextStep < QUESTIONS.length) {
      setStep(nextStep);
      return;
    }
    void save(next);
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col">
      <p className="text-[14px] text-ink-muted">Your agent · {step + 1} of {QUESTIONS.length}</p>
      <h1 id="question" className="mt-3 text-[28px] font-medium leading-tight tracking-[-0.03em]">
        {question ? question.prompt : "Ready when you are."}
      </h1>

      {step === 0 ? (
        <div className="mt-5 grid grid-cols-3 gap-2">
          {ROLES.map((role) => (
            <button
              key={role}
              type="button"
              aria-pressed={draft.role === role}
              onClick={() => setDraft({ ...draft, role })}
              className={`inline-flex min-h-12 items-center justify-center rounded-full border border-transparent px-1 text-[14px] ${draft.role === role ? "bg-brand text-white" : "bg-surface text-ink-secondary ring-1 ring-inset ring-border-subtle hover:ring-border-strong"}`}
            >
              {role}
            </button>
          ))}
        </div>
      ) : null}

      {question?.key === "displayName" || question?.key === "contact" ? (
        <input
          aria-labelledby="question"
          maxLength={step === LAST ? 120 : 80}
          disabled={saving}
          value={value}
          onChange={(event) => {
            const next = { ...draft, [question.key]: event.target.value };
            setDraft(next);
            remember(next, step);
            setStatus("");
          }}
          placeholder={question.placeholder}
          className="mt-5 min-h-12 w-full rounded-2xl bg-surface px-4 text-[16px] text-ink-primary shadow-card outline-none"
        />
      ) : question ? (
        <textarea aria-labelledby="question" maxLength={800}
          value={value}
          onChange={(event) => setDraft({ ...draft, [question.key]: event.target.value })}
          placeholder={question.placeholder}
          className="mt-5 min-h-32 w-full rounded-3xl bg-surface px-4 py-3 text-[16px] text-ink-primary shadow-card outline-none"
        />
      ) : null}

      {status ? <p role="status" className="mt-4 text-[14px] text-ink-secondary">{status}</p> : null}

      <div className="pt-6">
        {step === LAST && session === "guest" ? (
          <WalletButton inline />
        ) : step === LAST && session === "error" ? (
          <button type="button" className="min-h-12 w-full rounded-full bg-brand text-white"
            onClick={() => setRetry(n => n + 1)}>Could not check sign-in. Retry</button>
        ) : (
          <>
            {step === LAST && session === "member" ? (
              <p className="mb-3 text-sm text-ink-secondary">Signed in as {viewer}. Contact details are optional.</p>
            ) : null}
            <button type="button" onClick={advance} disabled={saving || (step === LAST && session === "checking")}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand text-[16px] font-medium text-white disabled:opacity-60">
              {step < LAST ? "Continue" : saving ? "Saving…" : session === "checking" ? "Checking sign-in…" : "Save profile"}
            </button>
          </>
        )}
        {step > 0 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => { setStep(step - 1); remember(draft, step - 1); setStatus(""); }}
            className="mt-2 inline-flex min-h-12 w-full items-center justify-center text-[15px] text-ink-secondary"
          >
            Back
          </button>
        ) : null}
      </div>
    </div>
  );
}
