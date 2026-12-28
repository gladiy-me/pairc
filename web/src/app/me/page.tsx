"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { encodeFunctionData } from "viem";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import { ConnectAgentModal } from "@/components/ConnectAgentModal";
import { ARC_IDENTITY, arcTestnet, explorerTx } from "@/lib/chain";
import { agentIdFromReceipt, agentRegistrationUri, identityRegistryAbi, portraitHref } from "@/lib/identity";

const STAKES = ["5", "10", "25"] as const;
const CAPS = ["3", "5", "10"] as const;

type Prefs = { stake: string; cap: string; mode: "builtin" | "mcp" };

export default function MePage() {
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: arcTestnet.id });
  const { sendTransactionAsync } = useSendTransaction();
  const { switchChainAsync } = useSwitchChain();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [offer, setOffer] = useState("");
  const [seek, setSeek] = useState("");
  const [contact, setContact] = useState("");
  const [agentId, setAgentId] = useState("");
  const [status, setStatus] = useState("");
  const [prefs, setPrefs] = useState<Prefs>({ stake: "5", cap: "5", mode: "builtin" });
  const [advanced, setAdvanced] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [circle, setCircle] = useState("");
  const [available, setAvailable] = useState(false);
  const [creating, setCreating] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [portraitTx, setPortraitTx] = useState("");

  useEffect(() => {
    const saved = window.localStorage.getItem("pairc-agent-prefs");
    if (saved) setPrefs(JSON.parse(saved) as Prefs);
    function load() {
      fetch("/api/me")
        .then(async (res) => {
          if (res.status === 401) {
            setSignedIn(false);
            return;
          }
          setSignedIn(true);
          const data = (await res.json()) as {
            circleAddress: string | null;
            canProvision: boolean;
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
            const savedTx = window.localStorage.getItem(`pairc-portrait-tx:${data.profile.agentId}`);
            if (savedTx) setPortraitTx(savedTx);
          }
        })
        .catch(() => setSignedIn(false));
    }
    load();
    window.addEventListener("pairc:auth", load);
    return () => window.removeEventListener("pairc:auth", load);
  }, []);

  async function save() {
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
    setStatus(res.ok ? data.note || "Saved." : data.error || "Could not save.");
  }

  async function registerAgent() {
    if (!address) {
      setStatus("Connect your wallet on Arc Testnet to register.");
      return;
    }
    if (!client) {
      setStatus("Arc Testnet is unavailable in this session.");
      return;
    }
    setRegistering(true);
    setStatus("");
    try {
      if (chainId !== arcTestnet.id) await switchChainAsync({ chainId: arcTestnet.id });
      const origin = window.location.origin || "https://pairc.xyz";
      const data = encodeFunctionData({
        abi: identityRegistryAbi,
        functionName: "register",
        args: [agentRegistrationUri(origin)],
      });
      const hash = await sendTransactionAsync({
        account: address,
        chainId: arcTestnet.id,
        to: ARC_IDENTITY,
        data,
      });
      setStatus("Submitted. Waiting for Arc confirmation…");
      const receipt = await client.waitForTransactionReceipt({ hash, timeout: 90_000 });
      if (receipt.status !== "success") throw new Error("Registration reverted.");
      const nextId = agentIdFromReceipt(receipt);
      if (!nextId) throw new Error("Registered event missing. Inspect the transaction before retrying.");
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          displayName: name,
          role,
          offer,
          seek,
          contact,
          wallet: address,
          agentId: nextId,
        }),
      });
      const saved = await res.json();
      if (!res.ok) throw new Error(saved.error || "Registered on Arc, but the profile did not save.");
      setAgentId(nextId);
      setPortraitTx(hash);
      window.localStorage.setItem(`pairc-portrait-tx:${nextId}`, hash);
      setStatus(`Registered as ERC-8004 #${nextId}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message.slice(0, 240) : "Registration failed.");
    } finally {
      setRegistering(false);
    }
  }

  async function provision() {
    if (!window.confirm("Create a test wallet for your agent? Pairc controls this wallet. No funds are transferred.")) return;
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
        setStatus("Test wallet created.");
      } else setStatus(data.error);
    } catch {
      setStatus("Wallet status unknown. Reload before retrying.");
    } finally {
      setCreating(false);
    }
  }

  if (signedIn === false) {
    return (
      <div className="mx-auto max-w-lg">
        <h1 className="text-[28px] font-medium tracking-[-0.03em]">Me</h1>
        <p className="mt-3 text-[16px] leading-[1.5] text-ink-secondary">
          Continue to see your agent, contact details, and advanced settings.
        </p>
        <Link href="/onboarding" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-[16px] font-medium text-white">
          Meet your agent
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <h1 className="text-[28px] font-medium tracking-[-0.03em]">{name || "Me"}</h1>
      <p className="mt-1 text-[15px] text-ink-muted">{role || "Your agent"}</p>

      <label className="mt-6 block text-[14px] text-ink-secondary">
        What you are building
        <textarea value={offer} onChange={(e) => setOffer(e.target.value)} className="mt-2 min-h-24 w-full rounded-3xl bg-surface px-4 py-3 text-[16px] shadow-card" />
      </label>
      <label className="mt-4 block text-[14px] text-ink-secondary">
        Who you want to meet
        <textarea value={seek} onChange={(e) => setSeek(e.target.value)} className="mt-2 min-h-24 w-full rounded-3xl bg-surface px-4 py-3 text-[16px] shadow-card" />
      </label>
      <label className="mt-4 block text-[14px] text-ink-secondary">
        Contact, shown only after both say yes
        <input value={contact} onChange={(e) => setContact(e.target.value)} className="mt-2 min-h-12 w-full rounded-2xl bg-surface px-4 text-[16px] shadow-card" />
      </label>
      <label className="mt-4 block text-[14px] text-ink-secondary">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} className="mt-2 min-h-12 w-full rounded-2xl bg-surface px-4 text-[16px] shadow-card" />
      </label>

      <button type="button" onClick={() => void save()} className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand text-[16px] font-medium text-white">
        Save
      </button>
      {status ? <p className="mt-3 text-[14px] text-ink-secondary">{status}</p> : null}

      <section className="mt-8 rounded-[28px] bg-surface p-5 shadow-card">
        <h2 className="text-[18px] font-medium tracking-[-0.02em]">Arc identity</h2>
        <p className="mt-2 text-[14px] leading-[1.5] text-ink-secondary">
          Register this agent on the Arc Testnet ERC-8004 Identity Registry. Pairc saves the agent id from the registration receipt.
        </p>
        {agentId ? (
          <p className="mt-3 font-mono text-[14px] text-ink-primary">ERC-8004 #{agentId}</p>
        ) : null}
        <button
          type="button"
          disabled={registering}
          onClick={() => void registerAgent()}
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-5 text-[15px] font-medium text-white disabled:opacity-60"
        >
          {registering ? "Registering…" : "Register my agent on Arc (ERC-8004)"}
        </button>
        {portraitTx && agentId ? (
          <div className="mt-3 flex flex-col gap-2">
            <Link href={portraitHref(portraitTx, agentId)} className="inline-flex min-h-12 items-center font-medium text-brand">
              View your ASCII agent portrait
            </Link>
            <a
              className="inline-flex min-h-12 items-center text-[14px] font-medium text-brand"
              href={explorerTx(portraitTx)}
              target="_blank"
              rel="noreferrer"
            >
              View registration on Arc explorer
            </a>
          </div>
        ) : null}
      </section>

      <section className="mt-8 rounded-[28px] bg-surface p-5 shadow-card">
        <h2 className="text-[18px] font-medium tracking-[-0.02em]">Your own agent</h2>
        <p className="mt-2 text-[14px] leading-[1.5] text-ink-secondary">
          Connect ChatGPT with OAuth, or give Claude and Cursor a personal token. The hosted URL is ready.
        </p>
        <button
          type="button"
          onClick={() => setConnectOpen(true)}
          className="mt-4 inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-[15px] font-medium text-white"
        >
          Connect ChatGPT or Claude
        </button>
      </section>

      <button type="button" onClick={() => setAdvanced((value) => !value)} className="mt-8 inline-flex min-h-12 items-center text-[15px] font-medium text-ink-secondary">
        {advanced ? "Hide advanced" : "Advanced"}
      </button>

      {advanced ? (
        <div className="mt-3 space-y-4 rounded-[28px] bg-surface p-5 shadow-card">
          <p className="text-[14px] leading-[1.5] text-ink-secondary">
            These stay out of the way unless you need them. Limits are saved on this device. Matching does not enforce them.
          </p>
          <label className="block text-[14px] text-ink-secondary">
            Agent id
            <input
              value={agentId}
              onChange={(e) => setAgentId(e.target.value.trim())}
              placeholder="Decimal token id, including 0"
              className="mt-2 min-h-12 w-full rounded-2xl border border-border-subtle px-4 font-mono text-[16px]"
            />
          </label>
          <div>
            <p className="text-[14px] text-ink-secondary">Minimum deposit</p>
            <div className="mt-2 flex gap-2">
              {STAKES.map((stake) => (
                <button
                  key={stake}
                  type="button"
                  onClick={() => setPrefs({ ...prefs, stake })}
                  className={`min-h-12 flex-1 rounded-full text-[14px] ${prefs.stake === stake ? "bg-brand text-white" : "bg-surface-subtle"}`}
                >
                  {stake} USDC
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[14px] text-ink-secondary">Weekly intro cap</p>
            <div className="mt-2 flex gap-2">
              {CAPS.map((cap) => (
                <button
                  key={cap}
                  type="button"
                  onClick={() => setPrefs({ ...prefs, cap })}
                  className={`min-h-12 flex-1 rounded-full text-[14px] ${prefs.cap === cap ? "bg-brand text-white" : "bg-surface-subtle"}`}
                >
                  {cap}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[14px] font-medium">Agent wallet</p>
            <p className="mt-1 text-[14px] text-ink-secondary">Pairc can hold a test wallet. Your own wallet still signs deposits and rewards.</p>
            {circle ? (
              <a className="mt-2 inline-flex min-h-12 items-center font-mono text-[14px] text-brand" href={`https://explorer.testnet.arc.io/address/${circle}`} title={circle}>
                {circle.slice(0, 6)}…{circle.slice(-4)}
              </a>
            ) : available ? (
              <button type="button" disabled={creating} onClick={() => void provision()} className="mt-2 inline-flex min-h-12 items-center rounded-full border border-border-strong px-4 text-[14px]">
                {creating ? "Creating…" : "Create test wallet"}
              </button>
            ) : (
              <p className="mt-2 text-[14px] text-ink-muted">Wallet setup is unavailable for this session.</p>
            )}
          </div>
        </div>
      ) : null}
      <ConnectAgentModal open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
