"use client";

import { useEffect, useRef, useState } from "react";
import { formatUnits } from "viem";
import { createSiweMessage } from "viem/siwe";
import { useAccount, useBalance, useConnect, useDisconnect, useReadContract, useSignMessage, useSwitchChain } from "wagmi";
import { ARC_USDC, NATIVE_USDC_DECIMALS, USDC_DECIMALS, arcTestnet, explorerAddress } from "@/lib/chain";
import { formatUsdc, shortAddress } from "@/lib/format";
import { safeAuthorizeReturnPath } from "@/lib/oauthReturn";

const erc20Balance = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export function WalletButton({ inline = false, registration = false }: { inline?: boolean; registration?: boolean }) {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const { signMessageAsync } = useSignMessage();
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [viewerName, setViewerName] = useState("");
  const [signing, setSigning] = useState(false);
  const [signError, setSignError] = useState("");
  const root = useRef<HTMLDivElement>(null);

  const onArc = chainId === arcTestnet.id;
  const native = useBalance({ address, chainId: arcTestnet.id, query: { enabled: Boolean(address) && onArc } });
  const token = useReadContract({
    address: ARC_USDC,
    abi: erc20Balance,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    chainId: arcTestnet.id,
    query: { enabled: Boolean(address) && onArc },
  });

  useEffect(() => {
    if (inline) return;
    function onDoc(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [inline]);

  function onConnect() {
    const injected = typeof window !== "undefined" && "ethereum" in window;
    if (!injected || !connectors[0]) {
      setMissing(true);
      return;
    }
    setMissing(false);
    connect({ connector: connectors[0] });
  }

  const usdc =
    token.data !== undefined
      ? formatUsdc(formatUnits(token.data, USDC_DECIMALS))
      : native.data
        ? formatUsdc(formatUnits(native.data.value, native.data.decimals ?? NATIVE_USDC_DECIMALS))
        : "— USDC";

  async function ensureArc() {
    try {
      await switchChain({ chainId: arcTestnet.id });
    } catch {
      const ethereum = (window as unknown as { ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> } }).ethereum;
      if (!ethereum) return;
      await ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: `0x${arcTestnet.id.toString(16)}`,
            chainName: "Arc Testnet",
            nativeCurrency: { name: "USDC", symbol: "USDC", decimals: NATIVE_USDC_DECIMALS },
            rpcUrls: ["https://rpc.testnet.arc.io"],
            blockExplorerUrls: ["https://explorer.testnet.arc.io"],
          },
        ],
      });
    }
  }

  useEffect(() => {
    if (inline) return;
    function load() {
      fetch("/api/me")
        .then(async (res) => {
          if (!res.ok) {
            setSignedIn(false);
            setNeedsSignIn(true);
            setViewerName("");
            return;
          }
          const data = (await res.json()) as { viewer?: { name?: string } };
          setSignedIn(true);
          setNeedsSignIn(false);
          setViewerName(data.viewer?.name || "Signed in");
        })
        .catch(() => {
          setSignedIn(false);
          setNeedsSignIn(true);
        });
    }
    load();
    window.addEventListener("pairc:auth", load);
    return () => window.removeEventListener("pairc:auth", load);
  }, [isConnected, address, inline]);

  async function signIn() {
    if (!address) {
      onConnect();
      return;
    }
    setSigning(true);
    setSignError("");
    try {
      if (!onArc) await ensureArc();
      const nonceRes = await fetch("/api/auth/nonce");
      const nonceBody = (await nonceRes.json()) as { nonce?: string };
      if (!nonceRes.ok || !nonceBody.nonce) throw new Error("Could not start wallet sign-in.");
      const message = createSiweMessage({
        address,
        chainId: arcTestnet.id,
        domain: window.location.host,
        nonce: nonceBody.nonce,
        uri: window.location.origin,
        version: "1",
        statement: "Sign in to Pairc on Arc Testnet.",
      });
      const signature = await signMessageAsync({ message });
      const verifyRes = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, signature }),
      });
      const verifyBody = (await verifyRes.json()) as { error?: string };
      if (!verifyRes.ok) throw new Error(verifyBody.error || "Wallet sign-in failed.");
      setNeedsSignIn(false);
      setSignedIn(true);
      window.dispatchEvent(new Event("pairc:auth"));
      const returnTo = safeAuthorizeReturnPath(new URLSearchParams(window.location.search).get("returnTo") || "");
      if (returnTo) {
        window.location.assign(returnTo);
        return;
      }
      if (window.location.pathname === "/oauth/authorize") {
        window.location.reload();
      } else if (["/", "/agent"].includes(window.location.pathname)) {
        window.location.assign("/me");
      }
    } catch (error) {
      setSignError(error instanceof Error ? error.message : "Wallet sign-in failed.");
    } finally {
      setSigning(false);
    }
  }

  useEffect(() => {
    if (!inline && isConnected && !onArc) void ensureArc();
    // Switch once when a wallet connects on another chain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected, onArc, inline]);

  if (inline) {
    const connected = isConnected && !!address;
    return (
      <div>
        <p className="mb-4 text-sm text-ink-secondary">
          {connected
            ? "Sign a message to verify your wallet. No transaction or fee."
            : registration ? "Use the same wallet you signed in with." : "Connect a browser wallet to sign in on Arc Testnet. Your answers stay in this tab until you save."}
        </p>
        <button type="button" disabled={isPending || signing}
          onClick={() => connected ? void signIn() : onConnect()}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand px-4 font-medium text-white hover:bg-brand-hover disabled:opacity-60">
          {signing ? "Waiting for signature…" : isPending ? "Connecting…" : connected ? "Sign in with " + shortAddress(address) : "Connect wallet"}
        </button>
        {!connected && (missing || connectError) ? (
          <p role="alert" className="mt-3 text-sm text-ink-secondary">
            {missing ? "No browser wallet detected. Enable a wallet extension or open pairc.xyz in your wallet’s browser." : "Connection canceled or unavailable. Check your wallet and try again."}
          </p>
        ) : null}
        {connected && signError ? (
          <p role="alert" className="mt-3 text-sm text-ink-secondary">Sign-in did not finish. Check Arc Testnet in your wallet and try again.</p>
        ) : null}
      </div>
    );
  }

  if (!isConnected || !address) {
    if (signedIn) {
      return (
        <div className="relative" ref={root}>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="inline-flex min-h-12 max-w-[min(100%,14rem)] items-center rounded-full border border-border-subtle bg-surface px-4 text-[14px] font-medium text-ink-primary"
            aria-expanded={open}
          >
            {viewerName || "Signed in"}
          </button>
          {open ? (
            <div className="absolute right-0 top-12 z-30 w-[min(16rem,calc(100vw-2rem))] rounded-xl border border-border-subtle bg-surface p-4 shadow-modal">
              <p className="text-[13px] text-ink-secondary">Signed in as {viewerName || "your account"}.</p>
              <button
                type="button"
                onClick={() => {
                  void fetch("/api/auth/logout", { method: "POST" }).finally(() => {
                    setSignedIn(false);
                    setNeedsSignIn(true);
                    setOpen(false);
                    window.dispatchEvent(new Event("pairc:auth"));
                  });
                }}
                className="mt-3 inline-flex min-h-12 items-center text-[13px] text-ink-secondary"
              >
                Sign out
              </button>
            </div>
          ) : null}
        </div>
      );
    }
    return (
      <div className="relative">
        <button
          type="button"
          disabled={isPending}
          onClick={onConnect}
          className="inline-flex min-h-12 shrink-0 items-center whitespace-nowrap rounded-full border border-border-strong bg-transparent px-4 text-[14px] font-medium text-ink-primary hover:bg-surface-subtle"
        >
          Connect wallet
        </button>
        {missing ? (
          <p className="absolute right-0 top-12 z-30 w-[min(16rem,calc(100vw-2rem))] rounded-md border border-border-subtle bg-surface p-3 text-[13px] text-ink-secondary shadow-card">
            Enable a browser wallet or open pairc.xyz in your wallet’s browser.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative flex items-center gap-2" ref={root}>
      {needsSignIn ? (
        <button
          type="button"
          disabled={signing}
          onClick={() => void signIn()}
          className="inline-flex min-h-12 shrink-0 items-center whitespace-nowrap rounded-full bg-brand px-4 text-[14px] font-normal text-white hover:bg-brand-hover"
        >
          {signing ? "Waiting for signature…" : "Sign in"}
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-12 max-w-[min(100%,14rem)] items-center gap-2 rounded-full border border-border-subtle bg-surface px-3 text-[13px] font-medium text-ink-primary"
        aria-expanded={open}
      >
        <span className={`h-2 w-2 rounded-full ${onArc ? "bg-match-emerald" : "bg-live"}`} />
        <span className="font-mono tabular">{usdc}</span>
        <span className="font-mono text-ink-muted tabular">{shortAddress(address)}</span>
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-30 w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-border-subtle bg-surface p-4 shadow-modal">
          <p className="text-[13px] text-ink-muted">Arc Testnet</p>
          <p className="mt-2 font-mono text-[18px] font-medium tabular text-ink-primary">{usdc}</p>
          <p className="mt-1 text-[12px]">
            <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="inline-flex min-h-12 items-center font-mono tabular text-arc-blue hover:underline">
              {shortAddress(address)}
            </a>
          </p>
          <dl className="mt-4 space-y-2 text-[13px]">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Network</dt>
              <dd>{onArc ? "Arc Testnet · 5042002" : "Switch to Arc Testnet"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Agent ID</dt>
              <dd className="font-mono tabular">Assigned after registry</dd>
            </div>
          </dl>
          {!onArc ? (
            <button
              type="button"
              onClick={() => void ensureArc()}
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-arc-blue text-[14px] font-medium text-white hover:bg-arc-blue-hover"
            >
              Switch to Arc Testnet
            </button>
          ) : null}
          <a
            href="https://faucet.circle.com"
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex min-h-12 items-center text-[13px] text-arc-blue"
          >
            Get test USDC
          </a>
          {needsSignIn ? (
            <button
              type="button"
              disabled={signing}
              onClick={() => void signIn()}
              className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-brand text-[14px] font-medium text-white hover:bg-brand-hover"
            >
              {signing ? "Waiting for signature…" : "Continue"}
            </button>
          ) : null}
          {signError ? <p className="mt-2 text-[13px] text-signal-terracotta">{signError}</p> : null}
          <button
            type="button"
            onClick={() => {
              void fetch("/api/auth/logout", { method: "POST" }).finally(() => {
                disconnect();
                setOpen(false);
                window.dispatchEvent(new Event("pairc:auth"));
              });
            }}
            className="mt-3 inline-flex min-h-12 items-center text-[13px] text-ink-secondary"
          >
            Disconnect
          </button>
        </div>
      ) : null}
    </div>
  );
}
