"use client";

import { useEffect, useRef, useState } from "react";
import { formatUnits } from "viem";
import { useAccount, useBalance, useConnect, useDisconnect, useReadContract, useSwitchChain } from "wagmi";
import { ARC_USDC, arcTestnet } from "@/lib/chain";
import { formatUsdc, shortAddress } from "@/lib/format";

const erc20Balance = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export function WalletButton() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const [missing, setMissing] = useState(false);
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
    function onDoc(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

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
      ? formatUsdc(Number(formatUnits(token.data, 6)))
      : native.data
        ? formatUsdc(Number(formatUnits(native.data.value, native.data.decimals)))
        : "— USDC";

  if (!isConnected || !address) {
    return (
      <div className="relative">
        <button
          type="button"
          disabled={isPending}
          onClick={onConnect}
          className="inline-flex min-h-10 items-center rounded-full bg-surface-dark px-4 text-[14px] font-medium tracking-[-0.005em] text-white transition-colors duration-150 hover:bg-black"
        >
          Connect Wallet
        </button>
        {missing ? (
          <p className="absolute right-0 top-12 z-30 w-64 rounded-md border border-border-subtle bg-surface p-3 text-[13px] text-ink-secondary shadow-card">
            No browser wallet found. Install one and switch it to Arc Testnet.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border-subtle bg-surface px-3 text-[13px] font-medium text-ink-primary"
        aria-expanded={open}
      >
        <span className={`h-2 w-2 rounded-full ${onArc ? "bg-match-emerald" : "bg-signal-terracotta"}`} />
        <span className="font-mono tabular">{usdc}</span>
        <span className="font-mono text-ink-muted tabular">{shortAddress(address)}</span>
      </button>
      {open ? (
        <div className="absolute right-0 top-12 z-30 w-72 rounded-xl border border-border-subtle bg-surface p-4 shadow-modal">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-ink-muted">{"{ ARC TESTNET }"}</p>
          <p className="mt-2 font-mono text-[18px] font-medium tabular text-ink-primary">{usdc}</p>
          <p className="mt-1 font-mono text-[12px] text-ink-muted tabular">{address}</p>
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
              onClick={() => switchChain({ chainId: arcTestnet.id })}
              className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-full bg-arc-blue text-[14px] font-medium text-white hover:bg-arc-blue-hover"
            >
              Switch to Arc Testnet
            </button>
          ) : null}
          <a
            href="https://faucet.circle.com"
            target="_blank"
            rel="noreferrer"
            className="mt-3 block text-[13px] text-arc-blue"
          >
            Arc Testnet faucet
          </a>
          <button
            type="button"
            onClick={() => {
              disconnect();
              setOpen(false);
            }}
            className="mt-3 text-[13px] text-ink-secondary"
          >
            Disconnect
          </button>
        </div>
      ) : null}
    </div>
  );
}
