"use client";

import { useEffect, useMemo, useState } from "react";
import { useAccount } from "wagmi";
import { ConnectAgentModal } from "@/components/ConnectAgentModal";

const ROLES = ["Founder", "Smart Contract Dev", "Growth / GTM", "Auditor", "Designer", "Investor"];
const STAKES = ["5", "10", "25"] as const;
const CAPS = ["3", "5", "10"] as const;

type Prefs = { stake: string; cap: string; mode: "builtin" | "mcp" };

export default function AgentPage() {
  const { address } = useAccount();
  const [name, setName] = useState("");
  const [role, setRole] = useState("Founder");
  const [offer, setOffer] = useState("");
  const [seek, setSeek] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");
  const [prefs, setPrefs] = useState<Prefs>({ stake: "10", cap: "5", mode: "builtin" });
  const [connectOpen, setConnectOpen] = useState(false);
  const [circle, setCircle] = useState("");
  const [available, setAvailable] = useState(false);
  const [creating, setCreating] = useState(false);
  async function provision() {
    if (
      !window.confirm(
        "Create a developer-controlled Arc Testnet wallet through Circle? Pairc controls this wallet. No funds are transferred.",
      )
    )
      return;
    setCreating(true);
    try {
      const res = await fetch("/api/agent/wallet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ consent: true }),
      });
      const data = await res.json();
      if (res.ok) {
        setCircle(data.address);
        setStatus("Circle wallet created.");
      } else setStatus(data.error);
    } catch {
      setStatus("Wallet status unknown. Reload before retrying.");
    } finally {
      setCreating(false);
    }
  }
  const [agentId, setAgentId] = useState("");

  useEffect(() => {
    const saved = window.localStorage.getItem("pairc-agent-prefs");
    if (saved) setPrefs(JSON.parse(saved) as Prefs);
    function load() {
      setCircle("");
      setAvailable(false);
      fetch("/api/me")
        .then(async (res) => {
          if (res.status === 401) {
            setStatus("Sign in with your wallet to open your agent.");
            return;
          }
          const data = (await res.json()) as {
            circleAddress: string | null;
            canProvision: boolean;
            viewer: { name: string };
            profile: null | {
              displayName: string;
              role: string;
              offer: string;
              seek: string;
              contact: string;
              agentId: string;
            };
          };
          setCircle(data.circleAddress || "");
          setAvailable(data.canProvision);
          if (data.profile) {
            setName(data.profile.displayName);
            setRole(data.profile.role);
            setOffer(data.profile.offer);
            setSeek(data.profile.seek);
            setContact(data.profile.contact);
            setAgentId(data.profile.agentId);
          } else if (data.viewer.name !== "Dev Viewer") {
            setName(data.viewer.name);
          }
        })
        .catch(() => setStatus("Could not load your agent."));
    }
    load();
    window.addEventListener("pairc:auth", load);
    return () => window.removeEventListener("pairc:auth", load);
  }, []);

  const mandate = useMemo(
    () => ({
      offer: offer || "Waiting for what you can offer.",
      seek: seek || "Waiting for who you want to meet.",
    }),
    [offer, seek],
  );

  async function draft() {
    const res = await fetch("/api/agent/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: note }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data.error || "Could not read that note.");
      return;
    }
    setOffer(data.draft.offer);
    setSeek(data.draft.seek);
    setStatus(data.reply);
  }

  async function activate() {
    window.localStorage.setItem("pairc-agent-prefs", JSON.stringify(prefs));
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        displayName: name,
        role,
        offer,
        seek,
        contact,
        wallet: address ?? "",
        agentId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data.error || "Could not save the profile.");
      return;
    }
    setStatus(data.note || `Agent saved. New intros: ${data.proposalsCreated}.`);
  }

  return (
    <div className="mx-auto grid max-w-[1040px] gap-8 lg:grid-cols-[1.4fr_0.8fr]">
      <section>
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-signal-terracotta">{"{ MY AGENT }"}</p>
        <h1 className="mt-3 font-serif text-[28px] leading-[1.12] tracking-[-0.015em] sm:text-[36px]">
          Tell your agent what you&apos;re building, and who would change its trajectory.
        </h1>
        <label className="mt-6 block text-[13px] text-ink-muted">
          A short note, if you would rather talk than fill the form
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="I ship a mobile USDC wallet on Arc. Looking for a growth marketer who has launched mobile apps."
            className="mt-1 min-h-24 w-full rounded-md border border-border-subtle bg-surface px-3 py-2 text-[16px] text-ink-primary outline-none"
          />
        </label>
        <button type="button" onClick={draft} className="mt-2 inline-flex min-h-11 items-center text-[14px] font-medium text-arc-blue">
          Draft from this note
        </button>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="text-[13px] text-ink-muted">
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-md border border-border-subtle bg-surface px-3 py-2 text-[16px] text-ink-primary"
            />
          </label>
          <label className="text-[13px] text-ink-muted">
            Contact, shown only after both accept
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-md border border-border-subtle bg-surface px-3 py-2 text-[16px] text-ink-primary"
            />
          </label>
        </div>

        <fieldset className="mt-6">
          <legend className="text-[14px] font-medium">What you are building and can offer</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {ROLES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setRole(item)}
                className={`inline-flex min-h-11 items-center rounded-full border px-3 text-[13px] ${role === item ? "border-brand bg-brand text-white" : "border-border-subtle bg-surface text-ink-secondary"}`}
              >
                {item}
              </button>
            ))}
          </div>
          <textarea
            value={offer}
            onChange={(e) => setOffer(e.target.value)}
            className="mt-3 min-h-24 w-full rounded-md border border-border-subtle bg-surface px-3 py-2 text-[16px]"
          />
        </fieldset>

        <label className="mt-6 block text-[14px] font-medium">
          Who you want to meet
          <textarea
            value={seek}
            onChange={(e) => setSeek(e.target.value)}
            placeholder="Mobile growth marketer who scaled a consumer fintech app past 50k users"
            className="mt-2 min-h-24 w-full rounded-md border border-border-subtle bg-surface px-3 py-2 text-[16px] font-normal"
          />
        </label>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <p className="col-span-full text-sm text-ink-secondary">
            Local preferences only. The matching service does not enforce these limits.
          </p>
          <Segment
            label="Minimum stake"
            options={STAKES}
            value={prefs.stake}
            onChange={(stake) => setPrefs({ ...prefs, stake })}
            suffix=" USDC"
          />
          <Segment
            label="Weekly intro cap"
            options={CAPS}
            value={prefs.cap}
            onChange={(cap) => setPrefs({ ...prefs, cap })}
          />
        </div>
        <div className="mt-4">
          <p className="text-[13px] text-ink-muted">Agent mode</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <ModeButton active={prefs.mode === "builtin"} onClick={() => setPrefs({ ...prefs, mode: "builtin" })}>
              Built-in Pairc agent
            </ModeButton>
            <ModeButton active={prefs.mode === "mcp"} onClick={() => setPrefs({ ...prefs, mode: "mcp" })}>
              ChatGPT or Claude via MCP
            </ModeButton>
          </div>
          <button
            type="button"
            onClick={() => setConnectOpen(true)}
            className="mt-3 inline-flex min-h-11 items-center text-[14px] font-medium text-brand"
          >
            Connect your agent
          </button>
        </div>

        <label className="mt-4 block text-[13px] text-ink-muted">
          ERC-8004 agent id
          <input
            value={agentId}
            onChange={(event) => setAgentId(event.target.value.trim())}
            placeholder="Decimal token id, including 0"
            className="mt-1 min-h-11 w-full rounded-md border border-border-subtle bg-surface px-3 py-2 font-mono text-[16px] text-ink-primary"
          />
        </label>

        <p className="mt-4 text-sm text-ink-secondary">
          Matching may send your name, role, offer and request to an AI provider. Keep private details out of those
          fields.
        </p>
        <button
          type="button"
          onClick={activate}
          className="mt-8 inline-flex min-h-11 items-center rounded-full bg-brand px-6 text-[14px] font-medium text-white hover:bg-brand-hover"
        >
          Save profile and find matches
        </button>
        {status ? <p className="mt-3 text-[14px] text-ink-secondary">{status}</p> : null}
        <section className="mt-5 space-y-3 rounded-xl border border-border-subtle bg-surface p-5 text-sm">
          <h2 className="font-medium">Circle agent wallet · Arc Testnet</h2>
          <p>Pairc controls this test wallet. Your connected wallet signs escrow transactions.</p>
          {circle ? (
            <a
              className="inline-flex min-h-11 items-center font-mono text-brand underline"
              href={"https://explorer.testnet.arc.io/address/" + circle}
              title={circle}
            >
              {circle.slice(0, 6)}…{circle.slice(-4)}
            </a>
          ) : available ? (
            <button className="inline-flex min-h-11 items-center rounded-full border px-4" disabled={creating} onClick={provision}>
              {creating ? "Creating…" : "Create test wallet"}
            </button>
          ) : (
            <p>Provisioning unavailable for this session.</p>
          )}
        </section>
        <ConnectAgentModal open={connectOpen} onClose={() => setConnectOpen(false)} />
      </section>

      <aside className="h-fit rounded-xl border border-live/20 bg-surface p-5 shadow-card lg:sticky lg:top-24">
        <p className="inline-flex items-center gap-2 rounded-full bg-live-tint px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-signal-terracotta">
          <span className="h-1.5 w-1.5 rounded-full bg-live" />
          {"{ AGENT MANDATE }"}
        </p>
        <h2 className="mt-3 text-[18px] font-medium tracking-[-0.015em]">{name || "Your agent"}</h2>
        <p className="text-[13px] text-ink-muted">{role}</p>
        <p className="mt-4 text-[13px] text-ink-muted">Offers</p>
        <p className="text-[15px] leading-[1.55] text-ink-secondary">{mandate.offer}</p>
        <p className="mt-3 text-[13px] text-ink-muted">Seeks</p>
        <p className="text-[15px] leading-[1.55] text-ink-secondary">{mandate.seek}</p>
        <dl className="mt-4 space-y-1 font-mono text-[12px] tabular text-ink-secondary">
          <div className="flex justify-between">
            <dt>Stake floor</dt>
            <dd>${prefs.stake}.00 USDC</dd>
          </div>
          <div className="flex justify-between">
            <dt>Weekly cap</dt>
            <dd>{prefs.cap}</dd>
          </div>
        </dl>
        <p className="mt-4 rounded-md bg-surface-subtle px-3 py-2 text-[13px] text-ink-secondary">
          Your raw notes and contact handle stay private until both sides click Accept.
        </p>
      </aside>
    </div>
  );
}

function Segment({
  label,
  options,
  value,
  onChange,
  suffix = "",
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  suffix?: string;
}) {
  return (
    <div>
      <p className="text-[13px] text-ink-muted">{label}</p>
      <div className="mt-2 flex rounded-md border border-border-subtle bg-surface p-1">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            className={`min-h-11 flex-1 rounded-sm font-mono text-[12px] tabular ${value === option ? "bg-brand text-white" : "text-ink-secondary"}`}
          >
            {option}
            {suffix}
          </button>
        ))}
      </div>
    </div>
  );
}

function ModeButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-11 rounded-md border px-3 py-2 text-left text-[13px] ${active ? "border-brand bg-brand-tint text-brand" : "border-border-subtle bg-surface"}`}
    >
      {children}
    </button>
  );
}
