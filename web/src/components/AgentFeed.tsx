"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { IntroCard, type IntroCardItem } from "@/components/IntroCard";
import { SettlementNote } from "@/components/SettlementNote";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { introEscrowHref } from "@/lib/escrowPrefill";
import { LoadingPreview } from "./LoadingPreview";
import { formatTestUsdc } from "@/lib/format";
import { hideName } from "@/lib/introCopy";
import { KEYWORD_FALLBACK_PREFIX } from "@/lib/match";

type InboxItem = {
  id: string;
  demo: boolean;
  myStatus: string;
  theirStatus: string;
  myRationale: string;
  myProvider: string;
  revealedContact: string | null;
  commitment: string;
  canDispute: boolean;
  disputeStatus: string;
  other: { id: string; displayName: string; role: string; offer: string; demo: boolean; wallet: string; agentId: string };
  onchain?: { label: string; txHash: string; introId: string; status: string } | null;
};

const SAMPLE: IntroCardItem = {
  id: "example-feed",
  demo: true,
  example: true,
  role: "Smart contract auditor",
  offer: "Reviewed four USDC contracts on Arc and can start next week.",
  rationale:
    "Your agent looked for someone who can review a contract before launch. Their experience includes the same token and network you use.",
  myStatus: "pending",
  theirStatus: "pending",
  displayName: "Aisha Rahman",
  contact: "Example contact: aisha.pairc",
  acceptedCount: 9,
};

export function AgentFeed() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [items, setItems] = useState<InboxItem[]>([]);
  const [accepted, setAccepted] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<InboxItem | null>(null);
  const [detail, setDetail] = useState<InboxItem | null>(null);
  const [sample, setSample] = useState<IntroCardItem>(SAMPLE);
  const [tab, setTab] = useState<"intros" | "rewards">("intros");
  const [stack, setStack] = useState(0);
  const [narrow, setNarrow] = useState(false);
  const [escrow, setEscrow] = useState("");
  const [rewards, setRewards] = useState<RewardItem[]>([]);
  const [meAgentId, setMeAgentId] = useState("");

  async function load() {
    try {
      const me = await fetch("/api/me");
      if (me.status === 401) {
        setError("");
        setSignedIn(false);
        setItems([]);
        return;
      }
      if (!me.ok) throw Error("Session unavailable");
      const meData = (await me.json()) as { profile?: { wallet?: string; agentId?: string } | null };
      setMeAgentId(meData.profile?.agentId || "");
      const [inbox, reputation] = await Promise.all([fetch("/api/inbox"), fetch("/api/reputation")]);
      const inboxData = await inbox.json();
      if (!inbox.ok) {
        setError(inboxData.error || "Could not load intros.");
        return;
      }
      setError("");
      setSignedIn(true);
      setItems(inboxData.items ?? []);
      if (reputation.ok) {
        const data = (await reputation.json()) as { items?: { accepted: number; profile: { id: string } }[] };
        const next: Record<string, number> = {};
        for (const row of data.items ?? []) next[row.profile.id] = row.accepted;
        setAccepted(next);
      }
    } catch {
      setError("Could not load introductions. Please refresh.");
    }
  }

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("pairc:auth", refresh);
    const media = window.matchMedia("(max-width: 639px)");
    const sync = () => setNarrow(media.matches);
    sync();
    media.addEventListener("change", sync);
    fetch("/api/chain")
      .then((res) => res.json())
      .then((data: { deployments?: { introEscrow?: string } }) => setEscrow(data.deployments?.introEscrow || ""))
      .catch(() => setEscrow(""));
    return () => {
      window.removeEventListener("pairc:auth", refresh);
      media.removeEventListener("change", sync);
    };
  }, []);

  const open = useMemo(() => {
    const rank = (item: InboxItem) => {
      if (item.myStatus === "accepted" && item.theirStatus === "accepted") return 0;
      if (item.myStatus === "accepted") return 1;
      if (item.myStatus === "pending") return 2;
      return 3;
    };
    return items
      .filter(
        (item) =>
          item.myStatus === "pending" ||
          (item.myStatus === "accepted" && item.theirStatus !== "declined") ||
          item.canDispute ||
          item.disputeStatus === "open",
      )
      .sort((a, b) => rank(a) - rank(b));
  }, [items]);

  async function decide(item: InboxItem, decision: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/api/inbox/respond", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ proposalId: item.id, decision,confirmShare:decision==="accepted" }),
      });
      const data = await result.json();
      if (!result.ok) {
        setError(data.error || "Could not save your decision.");
        return;
      }
      setConfirm(null);
      await load();
    } catch {
      setError("Connection interrupted. Refresh to check your decision.");
    } finally {
      setBusy(false);
    }
  }

  const [stake, setStake] = useState("5");
  useEffect(() => {
    setStake(readStake());
  }, [confirm]);

  function lockHref(item: InboxItem): string {
    return introEscrowHref({
      commitment: item.commitment,
      amount: stake,
      recipient: item.other.wallet,
      mine: meAgentId,
      theirs: item.other.agentId,
    });
  }

  function keywordFallback(item: InboxItem): boolean {
    return item.myProvider === "mock" || item.myRationale.startsWith(KEYWORD_FALLBACK_PREFIX);
  }

  function sampleDispute(item: InboxItem): boolean {
    return item.id.startsWith("sample-spam-dispute:");
  }

  function canLockDeposit(item: InboxItem): boolean {
    return !sampleDispute(item) && item.myStatus === "accepted" && item.theirStatus==="accepted" && !!item.commitment && !item.onchain;
  }

  async function dispute(item: InboxItem) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await fetch("/api/inbox/dispute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ proposalId: item.id }),
      });
      const data = await result.json();
      if (!result.ok) setError(data.error || "Could not send the dispute.");
      else await load();
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (stack >= open.length) setStack(Math.max(0, open.length - 1));
  }, [open.length, stack]);

  return (
    <div className="mx-auto max-w-xl">
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("intros")}
          className={`inline-flex min-h-12 items-center rounded-full px-4 text-[14px] font-normal ${tab === "intros" ? "bg-brand text-white" : "bg-surface text-ink-secondary shadow-card"}`}
        >
          Intros
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("rewards");
            void loadRewards(signedIn === false, setRewards);
          }}
          className={`inline-flex min-h-12 items-center rounded-full px-4 text-[14px] font-normal ${tab === "rewards" ? "bg-brand text-white" : "bg-surface text-ink-secondary shadow-card"}`}
        >
          Rewards
        </button>
      </div>

      <h1 className="mt-6 pair-title">{tab === "rewards" ? "Rewards" : signedIn === false ? "Sample introduction" : "Your agent"}</h1>
      <p className="mt-2 text-[15px] leading-[1.5] text-ink-secondary">
        {tab === "rewards"
          ? "Offer a reward for a confirmed introduction. Fund it separately when you are ready."
          : signedIn === false
            ? "Try either answer. This example stays on your device."
            : open.length > 0
              ? `Your agent found ${open.length} ${open.length === 1 ? "person" : "people"} worth a look.`
              : signedIn
                ? "Find people in Matches. New introductions appear here."
                : error ? "" : "Loading your agent."}
      </p>

      {error ? (
        <p role="alert" className="mt-4 text-[14px] text-signal-terracotta">
          {error}
        </p>
      ) : null}

      {signedIn && tab==="intros" && open.length>0 && <Link className="mt-3 inline-flex min-h-12 items-center text-[14px] text-brand" href="/me?tab=matches">Review private suggestions →</Link>}
      <div className="mt-6 space-y-4">
        {tab === "rewards" ? (
          <RewardsPanel items={rewards} signedIn={signedIn} />
        ) : null}

        {tab === "intros" && signedIn === null && !error && <LoadingPreview kind="intro" />}
        {tab === "intros" && signedIn === false ? (
          <>
            <IntroCard
              item={sample}
              onYes={() => setSample({ ...SAMPLE, myStatus: "accepted", theirStatus: "pending" })}
              onNotNow={() => setSample({ ...SAMPLE, myStatus: "declined" })}
            />
            <div className="flex flex-wrap gap-4">
              {sample.myStatus === "accepted" && sample.theirStatus === "pending" ? (
                <button
                  type="button"
                  className="inline-flex min-h-12 items-center text-[14px] font-medium text-brand"
                  onClick={() => setSample({ ...SAMPLE, myStatus: "accepted", theirStatus: "accepted" })}
                >
                  Simulate their acceptance
                </button>
              ) : null}
              {sample.myStatus !== "pending" ? (
                <button
                  type="button"
                  className="inline-flex min-h-12 items-center text-[14px] font-medium text-ink-secondary"
                  onClick={() => setSample(SAMPLE)}
                >
                  Reset example
                </button>
              ) : null}
            </div>
            <p className="text-[14px] leading-[1.5] text-ink-secondary">
              Names and contacts stay hidden until both people say yes.{" "}
              <Link href="/onboarding" className="font-medium text-brand">
                Meet your agent
              </Link>
            </p>
          </>
        ) : null}

        {tab === "intros" && signedIn && open.length === 0 ? (
          <div className="rounded-[28px] bg-surface p-5 shadow-card">
            <p className="text-[16px] text-ink-secondary">No intro is waiting on you right now.</p>
            <Link href="/me?tab=matches" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-5 text-[16px] font-medium text-white">
              Find matches
            </Link>
            <Link href="/me" className="mt-3 inline-flex min-h-12 items-center font-medium text-brand">
              Update what you are looking for
            </Link>
          </div>
        ) : null}

        {tab === "intros" && signedIn
          ? (narrow ? open.slice(stack, stack + 1) : open).map((item) => (
              <IntroCard
                key={item.id}
                busy={busy}
                item={{
                  id: item.id,
                  demo: item.demo,
                  role: item.other.role,
                  offer: item.other.offer,
                  rationale:
                    item.myStatus === "accepted" && item.theirStatus === "accepted"
                      ? item.myRationale
                      : hideName(item.myRationale, item.other.displayName),
                  myStatus: item.myStatus,
                  theirStatus: item.theirStatus,
                  displayName: item.other.displayName,
                  contact: item.revealedContact,
                  acceptedCount: accepted[item.other.id],
                  demoExample: sampleDispute(item),
                  keywordFallback: keywordFallback(item),
                  onchainStatus: item.onchain?.status,
                  onchainLabel: item.onchain?.label,
                  lockHref: canLockDeposit(item) ? lockHref(item) : undefined,
                }}
                onYes={() => setConfirm(item)}
                onNotNow={() => void decide(item, "declined")}
                onMore={() => setDetail(item)}
              />
            ))
          : null}
        {tab === "intros" && signedIn && narrow && open.length > 1 ? (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={stack === 0}
              onClick={() => setStack((value) => Math.max(0, value - 1))}
              className="inline-flex min-h-12 items-center px-2 text-[14px] font-medium text-ink-secondary disabled:opacity-40"
            >
              Previous
            </button>
            <p className="text-[13px] text-ink-muted">
              {Math.min(stack + 1, open.length)} of {open.length}
            </p>
            <button
              type="button"
              disabled={stack >= open.length - 1}
              onClick={() => setStack((value) => Math.min(open.length - 1, value + 1))}
              className="inline-flex min-h-12 items-center px-2 text-[14px] font-medium text-ink-secondary disabled:opacity-40"
            >
              Next
            </button>
          </div>
        ) : null}
      </div>

      {confirm ? (
        <BottomSheet title="Confirm this intro" close={() => setConfirm(null)}>
          <h2 className="text-[22px] font-medium tracking-[-0.03em]">Yes, introduce us</h2>
          <p className="mt-3 text-[15px] leading-[1.5] text-ink-secondary">
            Once both owners agree, PAIRC shares names, wallets, agent IDs and private contacts. A testnet deposit is separate.
          </p>
          <p className="mt-3 font-mono text-[16px] tabular text-ink-primary">{stake} USDC</p>
          {sampleDispute(confirm) ? (
            <p className="mt-2 text-[14px] text-ink-muted">Demo example. No USDC moves.</p>
          ) : confirm.demo ? (
            <p className="mt-2 text-[14px] text-ink-muted">Demo persona. You can still lock test USDC on Arc Testnet.</p>
          ) : null}
          {confirm.onchain?.status ? (
            <p className="mt-2 text-[14px] font-medium text-arc-blue">
              Arc escrow · {confirm.onchain.status}
              {confirm.onchain.label ? ` · ${confirm.onchain.label}` : ""}
            </p>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => void decide(confirm, "accepted")}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand text-[16px] font-medium text-white"
          >
            Confirm
          </button>
          {confirm.onchain?.txHash ? (
            <a
              className="mt-2 inline-flex min-h-12 items-center text-[14px] font-medium text-brand"
              href={explorerTx(confirm.onchain.txHash)}
              target="_blank"
              rel="noreferrer"
            >
              View on Arc explorer
            </a>
          ) : !canLockDeposit(confirm) ? null : (
            <Link
              href={lockHref(confirm)}
              className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-brand px-5 text-[16px] font-medium text-brand"
            >
              Lock deposit on Arc
            </Link>
          )}
          {!sampleDispute(confirm) && escrow ? (
            <a
              className="mt-2 inline-flex min-h-12 items-center text-[14px] font-medium text-brand"
              href={explorerAddress(escrow)}
              target="_blank"
              rel="noreferrer"
            >
              View escrow contract
            </a>
          ) : null}
        </BottomSheet>
      ) : null}

      {detail ? (
        <BottomSheet title="Intro details" close={() => setDetail(null)}>
          <h2 className="text-[22px] font-medium tracking-[-0.03em]">This intro</h2>
          {sampleDispute(detail) ? (
            <p className="mt-3 rounded-2xl bg-surface-subtle px-4 py-3 text-[14px] font-medium text-ink-secondary">
              Demo example. This is not a real dispute.
            </p>
          ) : null}
          {keywordFallback(detail) ? (
            <p className="mt-3 text-[13px] font-medium text-ink-muted">Keyword match · model unavailable</p>
          ) : null}
          <p className="mt-3 text-[15px] leading-[1.5] text-ink-secondary">{detail.myRationale}</p>
          <p className="mt-3 text-[14px] text-ink-secondary">Spam reports can cost the deposit.</p>
          {detail.onchain?.status ? (
            <p className="mt-3 text-[14px] font-medium text-arc-blue">
              Arc escrow · {detail.onchain.status}
              {detail.onchain.label ? ` · ${detail.onchain.label}` : ""}
            </p>
          ) : null}
          <SettlementNote
            kind="intro"
            demo={sampleDispute(detail)}
            commitment={detail.commitment}
            amount={stake}
            indexed={Boolean(detail.onchain)}
            recipient={detail.other.wallet}
            mine={meAgentId}
            theirs={detail.other.agentId}
            status={detail.onchain?.status}
          />
          {detail.myStatus === "pending" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                const current = detail;
                setDetail(null);
                void decide(current, "spam");
              }}
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full border border-border-strong text-[15px] font-medium"
            >
              Report spam
            </button>
          ) : null}
          {detail.canDispute ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void dispute(detail)}
              className="mt-3 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand text-[15px] font-medium text-white"
            >
              Dispute
            </button>
          ) : null}
        </BottomSheet>
      ) : null}
    </div>
  );
}

type RewardItem = {
  id: string;
  brief: string;
  amountUsdc: string;
  status: string;
  demo: boolean;
};

const EXAMPLE_REWARDS: RewardItem[] = [
  {
    id: "example-reward-growth",
    brief: "Find a growth marketer who has launched a mobile wallet and can run a January launch.",
    amountUsdc: "400",
    status: "open",
    demo: true,
  },
  {
    id: "example-reward-audit",
    brief: "Find a smart contract auditor for an Arc USDC indexer before the January launch.",
    amountUsdc: "250",
    status: "open",
    demo: true,
  },
];

async function loadRewards(signedOut: boolean, setRewards: (items: RewardItem[]) => void) {
  if (signedOut) {
    setRewards(EXAMPLE_REWARDS);
    return;
  }
  const res = await fetch("/api/bounties");
  if (res.status === 401) {
    setRewards(EXAMPLE_REWARDS);
    return;
  }
  const data = (await res.json()) as { items?: RewardItem[] };
  if (res.ok) setRewards(data.items ?? []);
}

function RewardsPanel({ items, signedIn }: { items: RewardItem[]; signedIn: boolean | null }) {
  return (
    <div className="space-y-4">
      {signedIn === false ? (
        <p className="text-[14px] leading-[1.5] text-ink-secondary">These rewards are examples. Continue to see live ones.</p>
      ) : null}
      {items.map((item) => (
        <article key={item.id} className="rounded-[28px] bg-surface p-5 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="break-all font-mono text-[18px] font-medium tabular text-bounty">{formatTestUsdc(item.amountUsdc)}</p>
            {item.demo ? (
              <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-[12px] font-medium text-ink-secondary">Demo</span>
            ) : (
              <span className="text-[13px] text-ink-muted">{item.status === "open" ? "Open" : item.status}</span>
            )}
          </div>
          <h2 className="mt-3 text-[22px] font-medium leading-tight tracking-[-0.03em]">{item.brief}</h2>
        </article>
      ))}
      <Link href="/bounties" className="inline-flex min-h-12 items-center font-medium text-brand">
        Open rewards
      </Link>
    </div>
  );
}

function readStake(): string {
  try {
    const saved = window.localStorage.getItem("pairc-agent-prefs");
    if (!saved) return "5";
    const prefs = JSON.parse(saved) as { stake?: string };
    return prefs.stake || "5";
  } catch {
    return "5";
  }
}
