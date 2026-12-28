"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/Modal";
import { OnchainStatus } from "@/components/OnchainStatus";
import { SettlementNote } from "@/components/SettlementNote";
import { formatUsdc, shortHash } from "@/lib/format";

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

  async function load() {
    const res = await fetch("/api/bounties");
    const data = await res.json();
    if (res.ok) {
      setError("");
      setItems(data.items);
    } else {
      setError(
        res.status === 401 ? "Sign in with your wallet to open bounties." : data.error || "Could not load bounties.",
      );
    }
  }

  useEffect(() => {
    load();
    const refresh = () => void load();
    window.addEventListener("pairc:auth", refresh);
    return () => window.removeEventListener("pairc:auth", refresh);
  }, []);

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
          ? "Save your agent before posting a bounty."
          : data.error || "Could not post the bounty.",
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
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-bounty">{"{ BOUNTIES }"}</p>
          <h1 className="mt-2 max-w-2xl font-serif text-[28px] leading-[1.12] tracking-[-0.015em] sm:text-[36px]">
            Post a brief, then fund it separately on Arc Testnet.
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-[14px] font-medium text-white hover:bg-brand-hover"
        >
          Post a Bounty
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFilter(item)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-3 text-[13px] ${filter === item ? "bg-brand text-white" : "border border-border-subtle bg-surface text-ink-secondary"}`}
          >
            {item}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSort(sort === "amount" ? "newest" : "amount")}
          className="ml-auto inline-flex min-h-11 items-center rounded-full border border-border-subtle bg-surface px-3 text-[13px] text-ink-secondary"
        >
          {sort === "amount" ? "Sort: Highest USDC" : "Sort: Newest"}
        </button>
      </div>

      {error ? <p className="mt-4 text-[14px] text-signal-terracotta">{error}</p> : null}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {visible.map((item) => (
          <article key={item.id} className="rounded-xl border border-border-subtle bg-surface p-6 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[20px] font-medium tabular text-bounty">{formatUsdc(item.amountUsdc)}</p>
              <span className="rounded-full bg-bounty-tint px-2 py-0.5 text-[12px] text-bounty">
                {item.onchain ? item.onchain.label : item.status === "open" ? "Open" : item.status}
              </span>
            </div>
            <h2 className="mt-3 break-words text-[18px] font-medium tracking-[-0.015em]">{item.brief}</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {item.demo ? (
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[12px] text-ink-secondary">
                  Sample
                </span>
              ) : null}
              <span className="rounded-full bg-surface-subtle px-2 py-0.5 font-mono text-[12px] text-ink-muted">
                {shortHash(item.needCommitment)}
              </span>
            </div>
            <p className="mt-4 text-[13px] text-ink-muted">Escrow pays the connector after both people confirm.</p>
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
            <button
              type="button"
              onClick={() => {
                setReferId(item.id);
                setReferNote("");
                setReferStatus("");
              }}
              className="mt-4 inline-flex min-h-11 items-center rounded-full border border-brand/30 bg-brand-tint px-4 text-[14px] font-medium text-brand"
            >
              Refer a match
            </button>
          </article>
        ))}
      </div>

      {referId ? (
        <Modal title="Refer a match" close={() => setReferId(null)}>
          <div className="w-full max-w-lg p-6">
            <h2 className="font-serif text-[28px] tracking-[-0.015em]">Refer a match</h2>
            <p className="mt-2 text-[14px] text-ink-secondary">
              Name who you would introduce and why they fit this bounty. Contact details stay off this note.
            </p>
            <label className="mt-4 block text-[13px] text-ink-muted">
              The match
              <textarea
                value={referNote}
                onChange={(e) => setReferNote(e.target.value)}
                className="mt-1 min-h-24 w-full rounded-md border border-border-subtle px-3 py-2 text-[16px] text-ink-primary"
              />
            </label>
            {referStatus ? <p className="mt-3 text-[13px] text-ink-secondary">{referStatus}</p> : null}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => save(refer)}
                className="inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-[14px] font-medium text-white"
              >
                Send referral
              </button>
              <button
                type="button"
                onClick={() => setReferId(null)}
                className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-5 text-[14px]"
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
            <h2 className="font-serif text-[28px] tracking-[-0.015em]">Post a bounty</h2>
            <p className="mt-2 text-[14px] text-ink-secondary">
              Saving a brief does not transfer USDC. Fund it separately from the board.
            </p>
            <label className="mt-4 block text-[13px] text-ink-muted">
              Who you need
              <textarea
                value={brief}
                onChange={(e) => setBrief(e.target.value)}
                className="mt-1 min-h-24 w-full rounded-md border border-border-subtle px-3 py-2 text-[16px] text-ink-primary"
              />
            </label>
            <label className="mt-3 block text-[13px] text-ink-muted">
              Amount in USDC
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-md border border-border-subtle px-3 py-2 font-mono text-[16px] tabular text-ink-primary"
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => save(post)}
                className="inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-[14px] font-medium text-white"
              >
                Save brief
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-5 text-[14px]"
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
