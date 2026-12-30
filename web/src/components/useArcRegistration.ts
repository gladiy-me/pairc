"use client";

import { useEffect, useRef, useState } from "react";
import { isHash, type Hash } from "viem";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import { ARC_IDENTITY, arcTestnet } from "@/lib/chain";
import {
  canContinue,
  checkRegistration,
  failureKind,
  messages,
  registrationData,
  type FeeReview,
} from "@/lib/registrationFee";
import type { ArcProof } from "@/lib/arcRegistration";

function read(key: string) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
function remember(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* The hash stays visible for manual recovery. */
  }
}

export function useArcRegistration(profile: string, wallet: string, agentId: string, linked: boolean) {
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: arcTestnet.id });
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const key = "pairc-registration:5042002:" + wallet.toLowerCase();
  const [pending, setPending] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<FeeReview>();
  const scope = useRef(0);
  const lock = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    scope.current++;
    setReview(undefined);
  }, [address, key, profile, linked, agentId]);
  useEffect(() => {
    active.current = true;
    const saved = read(key) || (agentId && read("pairc-portrait-tx:" + agentId));
    setPending(!linked && isHash(saved) ? saved : "");
    return () => {
      active.current = false;
    };
  }, [key, agentId, linked, profile]);

  async function run(existing?: string, forGenesis = false, approved?: FeeReview): Promise<ArcProof | undefined> {
    if (lock.current || !profile || !wallet || linked) return;
    lock.current = true;
    setBusy(true);
    setNote("");
    const generation = scope.current;
    const stale = () => !active.current || scope.current !== generation;
    let walletRequest = false;
    try {
      let hash: Hash;
      const previous = existing ?? (pending || read(key));
      if (previous !== "" || existing !== undefined) {
        setReview(undefined);
        if (!isHash(previous)) throw Error("Enter a registration hash starting with 0x.");
        hash = previous;
      } else {
        if (!address || address.toLowerCase() !== wallet.toLowerCase())
          throw Error("Connect the wallet you signed in with.");
        if (!client) throw Error("Arc Testnet is unavailable.");
        const check = await fetch("/api/genesis", { cache: "no-store", signal: AbortSignal.timeout(10000) });
        if (!check.ok) throw Error("Could not check your profile. Refresh and try again.");
        const current = await check.json();
        if (current.profile !== profile || current.wallet !== wallet || current.registration)
          throw Error("Profile changed or already linked. Refresh before registering.");
        if (forGenesis && current.remaining === 0)
          throw Error("Season full. You can still register your agent in your workspace.");
        if (stale()) return;
        setNote("Checking your balance and simulating registration…");
        const next = await checkRegistration(client, address);
        if (stale()) return;
        setNote("");
        if (!next.quote || !canContinue(approved, next)) {
          setReview({ ...next, increased: !!approved?.quote && !approved.issue && !next.issue });
          return;
        }
        setReview(undefined);
        walletRequest = true;
        setNote("Confirm one registration in your wallet. Gas is paid in test USDC.");
        if (chainId !== arcTestnet.id) await switchChainAsync({ chainId: arcTestnet.id });
        if (stale()) return;
        hash = await sendTransactionAsync({
          account: address,
          chainId: arcTestnet.id,
          to: ARC_IDENTITY,
          data: registrationData,
          ...next.quote.limits,
        });
        walletRequest = false;
        remember(key, hash);
        if (stale()) return;
        setPending(hash);
        setNote("Waiting for Arc confirmations…");
        const receipt = await client.waitForTransactionReceipt({ hash, confirmations: 3, timeout: 90000 });
        if (stale()) return;
        if (receipt.status !== "success") {
          remember(key, "");
          setPending("");
          throw Error("Registration reverted. You can try again.");
        }
        hash = receipt.transactionHash;
        remember(key, hash);
        setPending(hash);
      }
      if (!active.current) return;
      setNote("Verifying registration and ownership on Arc…");
      const res = await fetch("/api/agent/registration", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ link: true, profile, tx: hash }),
        signal: AbortSignal.timeout(18000),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) throw Error("Sign in again with the registering wallet.");
        if (res.status === 409) throw Error("Profile or registration changed. Refresh before continuing.");
        if (res.status === 422)
          throw Error(
            "Check the transaction in Explorer. Sign in with the wallet that registered and still owns the agent.",
          );
        if (res.status === 429) throw Error("Please wait a minute and check again.");
        throw Error("Waiting for Arc. Check the same transaction again in a moment.");
      }
      const proof: ArcProof = await res.json();
      remember(key, "");
      remember("pairc-portrait-tx:" + proof.id, proof.tx);
      setPending("");
      setNote("Registration verified on Arc Testnet.");
      return proof;
    } catch (e) {
      if (stale()) return;
      setReview(undefined);
      if (walletRequest && address) {
        const issue = failureKind(e, "wallet");
        if (issue === "funds" || issue === "estimate") setReview({ address, issue });
        setNote(messages[issue]);
        return;
      }
      setNote(
        e instanceof Error && e.name === "Error"
          ? e.message
          : read(key)
            ? "Confirmation pending. Check the saved transaction again."
            : "Registration interrupted. Check your wallet before retrying.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function forget() {
    if (lock.current) return;
    remember(key, "");
    setPending("");
    setNote("Check your wallet history before sending another transaction.");
  }
  return {
    run,
    busy,
    pending,
    note,
    forget,
    review,
    closeReview: () => {
      setReview(undefined);
      setNote("");
    },
    connected: !!address && address.toLowerCase() === wallet.toLowerCase(),
  };
}
