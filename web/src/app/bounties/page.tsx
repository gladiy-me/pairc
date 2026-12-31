"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { OnchainStatus } from "@/components/OnchainStatus";
import { SettlementNote } from "@/components/SettlementNote";
import { explorerAddress } from "@/lib/chain";
import { LoadingPreview } from "@/components/LoadingPreview";
import { formatTestUsdc, shortHash } from "@/lib/format";
import deployments from "@/lib/deployments.arc.json";

type Bounty = {
  id: string;
  brief: string;
  amountUsdc: string;
  status: string;
  needCommitment: string;
  demo: boolean;
  posterProfile: string;
  onchain?: { label: string; txHash: string; bountyId: string } | null;
};

const FILTERS = ["All", "Engineering", "Growth", "Security / Audit", "Design", "Fundraising", "Community"] as const;

const EXAMPLE_REWARDS: Bounty[] = [
  {
    id: "example-reward-growth",
    brief: "Find a growth marketer who has launched a mobile wallet and can run a January launch.",
    amountUsdc: "400",
    status: "open",
    needCommitment: "example",
    demo: true,
    posterProfile: "example",
  },
  {
    id: "example-reward-audit",
    brief: "Find a smart contract auditor for an Arc USDC indexer before the January launch.",
    amountUsdc: "250",
    status: "open",
    needCommitment: "example",
    demo: true,
    posterProfile: "example",
  },
];

function matchesFilter(brief: string, filter: (typeof FILTERS)[number]): boolean {
  const text = brief.toLowerCase();
  if (filter === "All") return true;
  if (filter === "Engineering") return /engineer|indexer|developer|foundry|solidity/.test(text);
  if (filter === "Community") return /community/.test(text);
  if (filter === "Growth") return /growth|marketer|launch/.test(text) && !/community/.test(text);
  if (filter === "Security / Audit") return /audit|security|auditor/.test(text);
  if (filter === "Design") return /design/.test(text);
  return /invest|fundrais|seed/.test(text);
}

export default function BountiesPage() {
  const [items, setItems] = useState<Bounty[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [sort, setSort] = useState<"amount" | "newest">("newest");
  const [open, setOpen] = useState(false);
  const [brief, setBrief] = useState("");
  const [amount, setAmount] = useState("250");
  const [error, setError] = useState("");
  const [referId, setReferId] = useState<string | null>(null);
  const [referNote, setReferNote] = useState("");
  const [referStatus, setReferStatus] = useState("");

  const [loading, setLoading] = useState(true);
  async function load() {
    try {
      const res = await fetch("/api/bounties");
      const data = await res.json();
      if (res.ok) {
        setError("");
        setItems(data.items);
      } else if (res.status === 401) {
        setError("");
        setItems(EXAMPLE_REWARDS);
      } else {
        setError(data.error || "Could not load rewards.");
      }
    } catch {
      setError("Could not load rewards. Please refresh.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const refresh = () => void load();
    window.addEventListener("pairc:auth", refresh);
    return () => window.removeEventListener("pairc:auth", refresh);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("create") === "1") setOpen(true);
    const id = params.get("refer");
    if (id && items.some(item => item.id === id && !item.demo)) setReferId(id);
    else if (id) return;
    if (id || params.has("create")) {
      params.delete("create");
      params.delete("refer");
      history.replaceState(history.state, "", location.pathname + (params.size ? "?" + params : ""));
    }
  }, [items]);

  const visible = useMemo(() => {
    const filtered = items.filter((item) => matchesFilter(item.brief, filter));
    return [...filtered].sort((a, b) => (sort === "amount" ? Number(b.amountUsdc) - Number(a.amountUsdc) : 0));
  }, [items, filter, sort]);

  const [saving, setSaving] = useState(false);
  async function save(task: () => Promise<void>) {
    if (saving) return;
    setSaving(true);
    try {
      await task();
    } catch {
      (referId ? setReferStatus : setError)("Connection interrupted. Refresh before retrying.");
    } finally {
      setSaving(false);
    }
  }

  async function refer() {
    if (!referId) return;
    const res = await fetch("/api/bounties/refer", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ bountyId: referId, note: referNote }),
    });
    const data = await res.json();
    if (!res.ok) {
      setReferStatus(data.error || "Could not record the referral.");
      return;
    }
    setReferStatus("Referral recorded. The poster reviews it before any intro.");
    setReferNote("");
  }

  async function post() {
    const res = await fetch("/api/bounties", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ brief, amountUsdc: amount }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(
        data.error === "no profile"
          ? "Meet your agent before offering a reward."
          : data.error || "Could not save the reward.",
      );
      return;
    }
    setBrief("");
    setError("");
    setOpen(false);
    await load();
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium tracking-[-0.03em] sm:text-[32px]">Rewards</h1>
          <p className="mt-2 max-w-xl text-[15px] leading-[1.5] text-ink-secondary">
            Offer a reward for a confirmed introduction. Fund it separately when you are ready.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-[15px] font-medium text-white hover:bg-brand-hover"
        >
          Offer a reward
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-1 gap-y-0 border-y border-border-subtle py-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={`reward-filter inline-flex min-h-11 items-center justify-center rounded-xl px-2.5 text-[13px] ${filter === item ? "bg-brand-tint font-medium text-brand" : "text-ink-secondary hover:bg-surface-subtle"}`}
          >
            {item}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSort(sort === "amount" ? "newest" : "amount")}
          className="reward-filter ml-auto inline-flex min-h-11 items-center px-2 text-[13px] font-medium text-ink-secondary hover:text-brand"
        >
          {sort === "amount" ? "Sort: Highest USDC" : "Sort: Newest"}
        </button>
      </div>

      {error ? <p className="mt-4 text-[14px] text-signal-terracotta">{error}</p> : null}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {loading && <><LoadingPreview kind="reward" /><LoadingPreview kind="reward" /></>}
        {!loading && !error && !visible.length && (
          <div className="py-6 text-ink-secondary" role="status">
            <p>{filter === "All" ? "No rewards yet." : "No rewards in this category yet."}</p>
            {filter !== "All" && <button className="min-h-12 text-brand" onClick={() => setFilter("All")}>Show all rewards</button>}
          </div>
        )}
        {visible.map((item) => (
          <article key={item.id} className="rounded-[28px] bg-surface p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="break-all font-mono text-[18px] font-medium tabular text-bounty">{formatTestUsdc(item.amountUsdc)}</p>
              <span className="rounded-full bg-live-tint px-2 py-0.5 text-[12px] text-ink-primary">
                {item.demo ? "Demo" : item.onchain ? item.onchain.label : item.status === "open" ? "Open" : item.status}
              </span>
            </div>
            <h2 className="mt-3 break-words text-[18px] font-medium tracking-[-0.015em]">{item.brief}</h2>
            {item.needCommitment !== "example" ? (
              <div className="mt-3">
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[12px] text-ink-muted">
                  {shortHash(item.needCommitment)}
                </span>
              </div>
            ) : null}
            <p className="mt-4 text-[13px] text-ink-muted">The reward pays the connector after both people confirm.</p>
            {!item.demo && <a
              href={explorerAddress(deployments.bountyEscrow)}
              className="mt-2 inline-flex min-h-12 items-center text-[14px] font-medium text-brand"
            >
              View on Arc explorer
            </a>}
            {item.onchain ? (
              <p className="mt-2">
                <OnchainStatus
                  label={`Onchain #${item.onchain.bountyId} · ${item.onchain.label}`}
                  txHash={item.onchain.txHash}
                />
              </p>
            ) : null}
            <SettlementNote
              kind="bounty"
              demo={item.demo}
              commitment={item.needCommitment}
              amount={item.amountUsdc}
              indexed={Boolean(item.onchain)}
            />
            {item.id.startsWith("example-") ? null : (
              <button
                type="button"
                onClick={() => {
                  setReferId(item.id);
                  setReferNote("");
                  setReferStatus("");
                }}
                className="mt-4 inline-flex min-h-12 items-center rounded-full bg-brand-tint px-4 text-[14px] font-medium text-brand"
              >
                Refer a match
              </button>
            )}
          </article>
        ))}
      </div>

      {referId ? (
        <Modal title="Refer a match" close={() => setReferId(null)}>
          <div className="w-full max-w-lg p-6">
            <h2 className="text-[24px] font-medium tracking-[-0.03em]">Refer a match</h2>
            <p className="mt-2 text-[14px] text-ink-secondary">
              Name who you would introduce and why they fit this bounty. Contact details stay off this note.
            </p>
            <label className="mt-4 block text-[13px] text-ink-muted">
              The match
              <textarea
                value={referNote}
                onChange={(e) => setReferNote(e.target.value)}
                className="mt-1 min-h-24 w-full rounded-2xl border border-border-subtle px-3 py-2 text-[16px] text-ink-primary"
              />
            </label>
            {referStatus ? <p className="mt-3 text-[13px] text-ink-secondary">{referStatus}</p> : null}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => save(refer)}
                className="inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-[14px] font-medium text-white"
              >
                Send referral
              </button>
              <button
                type="button"
                onClick={() => setReferId(null)}
                className="inline-flex min-h-12 items-center rounded-full border border-border-strong px-5 text-[14px]"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {open ? (
        <Modal title="Post a bounty" close={() => setOpen(false)}>
          <div className="w-full max-w-lg p-6">
            <h2 className="text-[24px] font-medium tracking-[-0.03em]">Offer a reward</h2>
            <p className="mt-2 text-[14px] text-ink-secondary">
              Saving this note does not move USDC. Fund it separately when you are ready.
            </p>
            <label className="mt-4 block text-[13px] text-ink-muted">
              Who you need
              <textarea
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                className="mt-1 min-h-24 w-full rounded-2xl border border-border-subtle px-3 py-2 text-[16px] text-ink-primary"
              />
            </label>
            <label className="mt-3 block text-[13px] text-ink-muted">
              Amount in USDC
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-2xl border border-border-subtle px-3 py-2 font-mono text-[16px] tabular text-ink-primary"
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => save(post)}
                className="inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-[14px] font-medium text-white"
              >
                Save reward
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-12 items-center rounded-full border border-border-strong px-5 text-[14px]"
              >
                Cancel
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
