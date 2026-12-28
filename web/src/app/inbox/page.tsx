"use client";

import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { OnchainStatus } from "@/components/OnchainStatus";
import { PaircMark } from "@/components/PaircMark";
import { SettlementNote } from "@/components/SettlementNote";
import { shortHash } from "@/lib/format";

type Item = {
  id: string;
  demo: boolean;
  scoreA: number;
  scoreB: number;
  myStatus: string;
  theirStatus: string;
  myRationale: string;
  revealedContact: string | null;
  commitment: string;
  agentAccepted: boolean;
  overrodeAgent: boolean;
  disputeStatus: "" | "open" | "upheld" | "overturned";
  canDispute: boolean;
  other: { displayName: string; role: string; offer: string; demo: boolean };
  onchain?: { label: string; txHash: string; introId: string } | null;
};

type Filter = "proposed" | "mutual" | "archived";

export default function InboxPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("proposed");
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);

  async function load() {
    const res = await fetch("/api/inbox");
    const data = await res.json();
    if (!res.ok) {
      setError(
        res.status === 401 ? "Sign in with your wallet to open the inbox." : data.error || "Could not load the inbox.",
      );
      return;
    }
    setError("");
    setItems(data.items);
  }

  useEffect(() => {
    load();
    const refresh = () => void load();
    window.addEventListener("pairc:auth", refresh);
    return () => window.removeEventListener("pairc:auth", refresh);
  }, []);

  const visible = useMemo(() => {
    const list = items ?? [];
    if (filter === "proposed") {
      return list.filter((item) => item.myStatus === "pending" || item.canDispute || item.disputeStatus === "open");
    }
    if (filter === "mutual")
      return list.filter((item) => item.myStatus === "accepted" && item.theirStatus === "accepted");
    return list.filter(
      (item) =>
        item.myStatus === "declined" ||
        item.myStatus === "spam" ||
        item.theirStatus === "spam" ||
        item.disputeStatus !== "" ||
        (item.myStatus === "accepted" && item.theirStatus !== "accepted"),
    );
  }, [items, filter]);

  const current = visible.find((item) => item.id === selected) ?? visible[0] ?? null;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const index = visible.findIndex((item) => item.id === current?.id);
      if (event.key === "j" || event.key === "J") {
        const next = visible[Math.min(visible.length - 1, index + 1)];
        if (next) setSelected(next.id);
      }
      if (event.key === "k" || event.key === "K") {
        const prev = visible[Math.max(0, index - 1)];
        if (prev) setSelected(prev.id);
      }
      if ((event.key === "a" || event.key === "A") && current?.myStatus === "pending") {
        document.getElementById("accept-intro")?.focus();
      }
      if ((event.key === "d" || event.key === "D") && current?.myStatus === "pending") {
        document.getElementById("decline-intro")?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, current]);

  const [sending, setSending] = useState(false);
  async function submit(proposalId: string, decision?: string) {
    if (sending) return;
    setSending(true);
    setError("");
    try {
      const result = await fetch(decision ? "/api/inbox/respond" : "/api/inbox/dispute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ proposalId, decision }),
      });
      if (!result.ok) {
        const data = await result.json();
        setError(data.error || "Could not save your decision.");
        return;
      }
      await load();
    } catch {
      setError("Connection interrupted. Refresh to check your decision.");
    } finally {
      setSending(false);
    }
  }
  const decide = submit;
  const dispute = (id: string) => submit(id);

  const counts = {
    proposed: (items ?? []).filter(
      (item) => item.myStatus === "pending" || item.canDispute || item.disputeStatus === "open",
    ).length,
    mutual: (items ?? []).filter((item) => item.myStatus === "accepted" && item.theirStatus === "accepted").length,
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-brand">{"{ INBOX }"}</p>
          <h1 className="mt-2 font-serif text-[28px] tracking-[-0.015em] sm:text-[36px]">Proposed intros</h1>
        </div>
        <p className="hidden font-mono text-[12px] text-ink-muted md:block">A Accept · D Decline · J/K Move</p>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {(
          [
            ["proposed", `Proposed (${counts.proposed})`],
            ["mutual", `Mutual matches (${counts.mutual})`],
            ["archived", "Archived"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setFilter(id);
              setMobileDetail(false);
            }}
            className={`inline-flex min-h-11 items-center rounded-full px-3 text-[13px] font-medium ${filter === id ? "bg-brand text-white" : "border border-border-subtle bg-surface text-ink-secondary"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {sending && <p role="status">Saving decision…</p>}
      {error ? (
        <p role="alert" className="mt-4 text-[14px] text-signal-terracotta">
          {error}
        </p>
      ) : null}

      {items && visible.length === 0 ? (
        <p className="mt-8 max-w-xl text-[15px] leading-[1.55] text-ink-secondary">
          {filter === "proposed"
            ? "Your inbox is quiet. Save your agent and it will only surface a fit when both sides would say yes."
            : "Nothing in this view yet."}
        </p>
      ) : null}

      <div
        inert={sending}
        className="mt-6 grid overflow-hidden rounded-xl border border-border-subtle bg-surface md:grid-cols-[360px_1fr]"
      >
        <div className={`${mobileDetail ? "hidden md:block" : "block"} border-border-subtle md:border-r`}>
          {visible.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelected(item.id);
                setMobileDetail(true);
              }}
              className={`flex w-full items-start gap-3 border-b border-border-subtle p-4 text-left ${current?.id === item.id ? "bg-brand-tint" : "bg-surface"}`}
            >
              <Avatar name={item.other.displayName} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-[14px] font-medium">{item.other.displayName}</span>
                  {item.myStatus === "pending" ? (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-live" aria-label="Unread" />
                  ) : null}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-ink-muted">{item.other.role}</span>
                <span className="mt-1 block text-[13px] leading-[1.4] text-ink-secondary">
                  {item.disputeStatus === "open"
                    ? "Preview dispute recorded."
                    : item.canDispute
                      ? "Marked spam. You can dispute this slash."
                      : item.myRationale}
                </span>
                {item.onchain ? (
                  <span className="mt-2 block">
                    <OnchainStatus label={item.onchain.label} txHash={item.onchain.txHash} />
                  </span>
                ) : null}
                <span className="mt-2 block text-[12px] font-medium text-brand md:hidden">Open intro</span>
              </span>
              <span className="flex flex-col items-end gap-2">
                <span className="font-mono text-[11px] tabular text-arc-blue">{item.demo ? "Sample" : "Arc Testnet"}</span>
                <span className="text-[16px] leading-none text-ink-muted md:hidden" aria-hidden="true">
                  ›
                </span>
              </span>
            </button>
          ))}
        </div>

        <div className={`${mobileDetail ? "block" : "hidden md:block"} p-4 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:p-6 sm:pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-6`}>
          {current ? (
            <IntroDetail item={current} onBack={() => setMobileDetail(false)} onDecide={decide} onDispute={dispute} />
          ) : (
            <p className="text-[15px] text-ink-secondary">Select an intro to review it.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function IntroDetail({
  item,
  onBack,
  onDecide,
  onDispute,
}: {
  item: Item;
  onBack: () => void;
  onDecide: (id: string, decision: string) => void;
  onDispute: (id: string) => void;
}) {
  const score = Math.round((Number(item.scoreA) + Number(item.scoreB)) / 2);
  return (
    <article>
      <button type="button" onClick={onBack} className="mb-4 inline-flex min-h-11 items-center text-[14px] text-ink-secondary md:hidden">
        Back to inbox
      </button>
      <div className="flex flex-wrap items-center gap-3">
        <PaircMark size={28} active={item.myStatus === "accepted" && item.theirStatus === "accepted"} />
        <div>
          <h2 className="text-[18px] font-medium tracking-[-0.015em]">You and {item.other.displayName}</h2>
          <p className="text-[13px] text-ink-muted">{item.other.role}</p>
        </div>
        {item.demo ? (
          <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[12px] text-ink-secondary">Sample</span>
        ) : null}
        <span className="inline-flex items-center gap-2 rounded-full bg-match-emerald-tint px-2.5 py-0.5 text-[12px] text-match-emerald">
          <span>{score >= 90 ? "Strong fit" : score >= 82 ? "Good fit" : "Possible fit"}</span>
          <span className="font-mono tabular">{Number.isFinite(score) ? score : "—"}</span>
        </span>
      </div>

      <section className="mt-6">
        <h3 className="text-[14px] font-medium">Why both agents said yes</h3>
        <p className="mt-2 text-[15px] leading-[1.55] text-ink-secondary">{item.myRationale}</p>
        <p className="mt-2 text-[13px] leading-[1.45] text-ink-muted">
          Contact details stay hidden until you both accept.
        </p>
      </section>

      <details className="mt-5 rounded-md border border-border-subtle bg-surface-subtle px-4 py-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-[14px] font-medium">Agent negotiation summary</summary>
        <p className="mt-2 text-[13px] leading-[1.45] text-ink-secondary">
          Your agent scored this pair at {item.scoreA}. The other agent scored it at {item.scoreB}. A proposal appears
          only when both agents would accept.
        </p>
      </details>

      <section className="mt-5 rounded-lg border border-arc-blue/20 bg-arc-blue-tint p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="font-mono text-[16px] font-medium tabular text-arc-blue">Stake preview</p>
            <p className="mt-1 max-w-md text-[13px] leading-[1.45] text-ink-secondary">
              {item.agentAccepted
                ? "Your agent accepted the fit. Marking spam here records a decline. Manage any separate stake in Arc Testnet escrow."
                : item.demo
                  ? "This sample was marked spam before the recipient agent accepted the fit. Half the stake stays held, the rest returns to the sender, and the sender can dispute the mark. The recipient is not paid."
                  : "This intro was marked spam before the recipient agent accepted the fit. A separate Arc Testnet stake may still be held. The recipient is not paid."}
            </p>
          </div>
          <p className="shrink-0 whitespace-nowrap font-mono text-[12px] tabular text-ink-muted" title={item.commitment}>
            Commitment {shortHash(item.commitment)}
          </p>
        </div>
        {item.onchain ? (
          <p className="mt-3">
            <OnchainStatus
              label={`Onchain #${item.onchain.introId} · ${item.onchain.label}`}
              txHash={item.onchain.txHash}
            />
          </p>
        ) : null}
        <SettlementNote kind="intro" demo={item.demo} commitment={item.commitment} indexed={Boolean(item.onchain)} />
      </section>

      {item.myStatus === "pending" ? (
        <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 mt-6 flex flex-wrap gap-2 border-t border-border-subtle bg-surface py-3 lg:bottom-0">
          <button
            id="accept-intro"
            type="button"
            onClick={() => onDecide(item.id, "accepted")}
            className="inline-flex min-h-11 items-center rounded-full bg-match-emerald px-6 text-[14px] font-medium text-white hover:bg-match-emerald-hover"
          >
            Accept Intro
          </button>
          <button
            id="decline-intro"
            type="button"
            onClick={() => onDecide(item.id, "declined")}
            className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-5 text-[14px] font-medium"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => onDecide(item.id, "spam")}
            className="inline-flex min-h-11 items-center rounded-full border border-signal-terracotta/30 px-5 text-[14px] font-medium text-signal-terracotta"
          >
            Mark spam
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          <p className="text-[14px] text-ink-secondary">
            {item.theirStatus === "spam"
              ? "The other side marked this intro as spam"
              : item.myStatus === "accepted"
                ? "Accepted"
                : item.overrodeAgent
                  ? "Marked spam · recorded as a decline"
                  : item.myStatus === "spam"
                    ? "Marked spam"
                    : "Declined"}
            {item.myStatus === "accepted" && item.theirStatus !== "accepted" && item.theirStatus !== "spam"
              ? " · Waiting on the other side"
              : ""}
          </p>
          {item.overrodeAgent ? (
            <p className="text-[13px] leading-[1.45] text-ink-secondary">
              Your agent had already accepted this fit, so the mark counts as a decline.
            </p>
          ) : null}
          {item.theirStatus === "spam" ? (
            <p className="text-[13px] leading-[1.45] text-ink-secondary">
              {item.demo
                ? "In this example, the sender can request review. No funds are held here."
                : "The sender can request review. Any held stake is managed in Arc Testnet escrow."}
            </p>
          ) : null}
          {item.canDispute ? (
            <button
              type="button"
              onClick={() => onDispute(item.id)}
              className="inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-[14px] font-medium text-white hover:bg-brand-hover"
            >
              Dispute
            </button>
          ) : null}
          {item.disputeStatus === "open" ? (
            <p className="text-[14px] text-ink-secondary">
              Preview dispute recorded. Onchain disputes require a separate wallet transaction.
            </p>
          ) : null}
        </div>
      )}

      {item.revealedContact ? (
        <p className="mt-3 text-[14px] text-match-emerald">Both of you said yes. Contact: {item.revealedContact}</p>
      ) : null}
      {item.demo ? (
        <p className="mt-2 text-[12px] text-ink-muted">
          {item.theirStatus === "spam" || item.disputeStatus !== ""
            ? "Sample sent intro, labeled so the dispute path is visible. A live slash still settles on the escrow."
            : "Sample personas accept when you do, so the reveal can be shown. A real match still needs both people."}
        </p>
      ) : null}
    </article>
  );
}
