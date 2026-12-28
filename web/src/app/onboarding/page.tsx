"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "wagmi";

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

export default function OnboardingPage() {
  const router = useRouter();
  const { address } = useAccount();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [status, setStatus] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    const saved = window.sessionStorage.getItem("pairc-onboarding-draft");
    if (saved) setDraft({ ...EMPTY, ...(JSON.parse(saved) as Draft) });
    function load() {
      fetch("/api/me")
        .then(async (res) => {
          setSignedIn(res.ok);
          if (!res.ok) return;
          const data = (await res.json()) as { profile: null | Draft & { role: string } };
          const draft = window.sessionStorage.getItem("pairc-onboarding-draft");
          if (draft) {
            const parsed = { ...EMPTY, ...(JSON.parse(draft) as Draft) };
            if (parsed.offer && parsed.seek && parsed.displayName) {
              void save(parsed);
              return;
            }
          }
          if (data.profile?.offer && data.profile.seek && !saved) {
            router.replace("/agent");
          }
        })
        .catch(() => setSignedIn(false));
    }
    load();
    window.addEventListener("pairc:auth", load);
    return () => window.removeEventListener("pairc:auth", load);
    // Resume a finished draft after Continue. save is stable enough for this page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const question = QUESTIONS[step];
  const value = question ? draft[question.key] : "";

  async function save(next: Draft) {
    window.sessionStorage.setItem("pairc-onboarding-draft", JSON.stringify(next));
    const me = await fetch("/api/me");
    if (!me.ok) {
      setSignedIn(false);
      setStatus("Continue to save this. Wallet choice comes next.");
      return;
    }
    setSignedIn(true);
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...next, wallet: address ?? "", agentId: "" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data.error || "Could not save that.");
      return;
    }
    window.sessionStorage.removeItem("pairc-onboarding-draft");
    router.push("/agent");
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
    window.sessionStorage.setItem("pairc-onboarding-draft", JSON.stringify(next));
    const nextStep = step + 1;
    if (nextStep < QUESTIONS.length) {
      setStep(nextStep);
      return;
    }
    void save(next);
  }

  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-lg flex-col">
      <p className="text-[14px] text-ink-muted">Your agent</p>
      <h1 className="mt-3 text-[28px] font-medium leading-tight tracking-[-0.03em]">
        {question ? question.prompt : "Ready when you are."}
      </h1>

      {step === 0 ? (
        <div className="mt-5 flex flex-wrap gap-2">
          {ROLES.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setDraft({ ...draft, role })}
              className={`inline-flex min-h-12 items-center rounded-full px-4 text-[14px] ${draft.role === role ? "bg-brand text-white" : "bg-surface text-ink-secondary shadow-card"}`}
            >
              {role}
            </button>
          ))}
        </div>
      ) : null}

      {question?.key === "displayName" || question?.key === "contact" ? (
        <input
          value={value}
          onChange={(event) => setDraft({ ...draft, [question.key]: event.target.value })}
          placeholder={question.placeholder}
          className="mt-5 min-h-12 w-full rounded-2xl bg-surface px-4 text-[16px] text-ink-primary shadow-card outline-none"
        />
      ) : question ? (
        <textarea
          value={value}
          onChange={(event) => setDraft({ ...draft, [question.key]: event.target.value })}
          placeholder={question.placeholder}
          className="mt-5 min-h-32 w-full rounded-3xl bg-surface px-4 py-3 text-[16px] text-ink-primary shadow-card outline-none"
        />
      ) : null}

      {status ? <p className="mt-4 text-[14px] text-ink-secondary">{status}</p> : null}

      <div className="mt-auto pt-8">
        <button
          type="button"
          onClick={advance}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand text-[16px] font-medium text-white"
        >
          {step < QUESTIONS.length - 1 ? "Continue" : signedIn ? "Find intros" : "Continue"}
        </button>
        {step > 0 ? (
          <button
            type="button"
            onClick={() => setStep(step - 1)}
            className="mt-2 inline-flex min-h-12 w-full items-center justify-center text-[15px] text-ink-secondary"
          >
            Back
          </button>
        ) : null}
      </div>
    </div>
  );
}
