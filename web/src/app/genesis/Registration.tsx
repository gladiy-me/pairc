"use client";

import { useState } from "react";
import { useArcRegistration } from "@/components/useArcRegistration";
import { WalletButton } from "@/components/WalletButton";
import { RegistrationReview } from "@/components/RegistrationReview";
import { explorerTx } from "@/lib/chain";
import { shortAddress } from "@/lib/format";

export function Registration({
  profile,
  full,
  wallet,
  id,
  onVerified,
}: {
  profile: string;
  full: boolean;
  wallet: string;
  id: string;
  onVerified: () => void;
}) {
  const arc = useArcRegistration(profile, wallet, id, false);
  const [hash, setHash] = useState("");
  const [create, setCreate] = useState(false);
  const check = async (existing?: string, confirm = false) => {
    const proof = await arc.run(existing, true, confirm ? arc.review : undefined);
    if (proof) onVerified();
  };
  return (
    <div className="gen-register">
      {arc.review && (
        <RegistrationReview
          review={arc.review}
          busy={arc.busy}
          onClose={arc.closeReview}
          onContinue={() => check(undefined, true)}
        />
      )}
      {arc.pending ? (
        <>
          <button className="gen-action" disabled={arc.busy} onClick={() => check(arc.pending)}>
            Check registration ↗
          </button>
          <p className="gen-note">A transaction is saved on this device. Checking it costs nothing.</p>
          <a className="gen-link" href={explorerTx(arc.pending)} target="_blank" rel="noreferrer">
            View transaction ↗
          </a>
          <button className="gen-link" disabled={arc.busy} onClick={arc.forget}>
            Dismiss saved hash
          </button>
        </>
      ) : full ? (
        <a className="gen-action" href="/me">
          Go to Pairc ↗
        </a>
      ) : !id || create ? (
        <>
          {arc.connected ? (
            <button className="gen-action" disabled={arc.busy} onClick={() => check()}>
              {arc.busy ? "Checking Arc…" : "Register on Arc ↗"}
            </button>
          ) : (
            <>
              <p className="gen-note">Connect {shortAddress(wallet)} to register.</p>
              <WalletButton inline registration />
            </>
          )}
          <p className="gen-note">
            One public ERC-8004 registration on Arc Testnet. Gas uses test USDC. This links your agent to your profile
            permanently. Your brief and contacts stay off-chain.
          </p>
        </>
      ) : (
        <p>Verify the registration for your saved agent or link another agent you own.</p>
      )}
      {arc.note && (
        <p className="gen-note" role="status">
          {arc.note}
        </p>
      )}
      <details open={!!id && !create && !arc.pending}>
        <summary>Already registered on Arc?</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void check(hash.trim());
          }}
        >
          <label>
            Registration transaction hash
            <input
              value={hash}
              placeholder="0x…"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              maxLength={66}
              pattern="0x[0-9a-fA-F]{64}"
              onChange={(e) => setHash(e.target.value)}
            />
          </label>
          <button className="gen-link" disabled={arc.busy}>
            Verify and link agent ↗
          </button>
        </form>
        <p className="gen-note">
          Use a direct registration from the wallet you signed in with. Linking permanently replaces any manual ID. No
          new transaction.
        </p>
        {!full && id && !create && !arc.pending && (
          <button className="gen-link" disabled={arc.busy} onClick={() => setCreate(true)}>
            Register a new agent instead
          </button>
        )}
      </details>
    </div>
  );
}
