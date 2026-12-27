"use client";

import { useEffect, useState } from "react";
import { ExplorerAddress } from "@/components/ExplorerLink";

type ChainState = {
  deployed: boolean;
  usdc: string;
  identityRegistry: string;
  deployments: { introEscrow: string; bountyEscrow: string };
};

export function SettlementNote({ kind }: { kind: "intro" | "bounty" }) {
  const [chain, setChain] = useState<ChainState | null>(null);

  useEffect(() => {
    fetch("/api/chain")
      .then((res) => res.json())
      .then((data: ChainState) => setChain(data))
      .catch(() => setChain(null));
  }, []);

  if (chain?.deployed) {
    const escrow = kind === "intro" ? chain.deployments.introEscrow : chain.deployments.bountyEscrow;
    return (
      <p className="mt-2 text-[12px] text-ink-muted">
        Settled on Arc testnet through <ExplorerAddress address={escrow} />. USDC uses the 6-decimal ERC-20 interface.
      </p>
    );
  }

  return (
    <p className="mt-2 text-[12px] leading-[1.45] text-ink-muted">
      {kind === "bounty"
        ? "Arc testnet registries are live. Bounty escrow addresses will show here as soon as they are published in config. Until then this screen records the brief and the referral."
        : "Arc testnet registries are live. Intro escrow addresses will show here as soon as they are published in config. Until then this screen records the same accept, decline, spam, dispute, and timeout outcomes."}
    </p>
  );
}
