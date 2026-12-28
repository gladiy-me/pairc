"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount, usePublicClient, useSendTransaction } from "wagmi";
import {
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  getAddress,
  isHex,
  keccak256,
  parseAbi,
  parseEventLogs,
  toBytes,
  zeroAddress,
  zeroHash,
  type Hex,
} from "viem";
import { ARC_USDC, arcTestnet, explorerAddress, explorerTx } from "@/lib/chain";
import { bountyStates, escrow, introStates, participant, tokenId } from "@/lib/escrow";
import { units } from "@/lib/money";

const money = (n: bigint) => formatUnits(n, 6) + " USDC";
const date = (n: bigint) => new Date(Number(n) * 1000).toLocaleString();
const button =
  "inline-flex min-h-12 items-center rounded-full border border-brand/40 px-4 py-3 text-sm text-brand hover:bg-brand-tint disabled:opacity-50";

function middle(value: string) {
  if (value.length <= 14) return value;
  return value.slice(0, 6) + "…" + value.slice(-4);
}
type Props = {
  kind: "intro" | "bounty";
  contract: string;
  config: string;
  initialAmount: string;
  commitment: string;
  initialRecipient?: string;
  initialMine?: string;
  initialTheirs?: string;
};

export function Desk({
  kind,
  contract,
  config,
  initialAmount,
  commitment,
  initialRecipient = "",
  initialMine = "",
  initialTheirs = "",
}: Props) {
  const intro = kind === "intro";
  const target = getAddress(contract);
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: arcTestnet.id })!;
  const { sendTransactionAsync } = useSendTransaction();
  const [values, set] = useState<Record<string, string>>({
    amount: initialAmount,
    commitment,
    recipient: initialRecipient,
    mine: initialMine,
    theirs: initialTheirs,
  });
  const [busy, lock] = useState(false);
  const [notice, notify] = useState("");
  const [hash, track] = useState<Hex>();
  const [loaded, show] = useState<Awaited<ReturnType<typeof lookup>>>();
  const storageKey = "pairc:5042002:" + target + ":" + commitment;
  useEffect(() => {
    if (!commitment) return;
    try {
      const id = localStorage.getItem(storageKey);
      if (id) {
        set((prev) => ({ ...prev, id }));
        notify("Saved ID found on this device. Refresh to verify on Arc before funding again.");
      }
    } catch {
      /* Escrow lookup also works without device storage. */
    }
  }, [storageKey, commitment]);
  const active = address && chainId === arcTestnet.id;
  const field = (name: string, label: string) => (
    <label className="block text-sm">
      {label}
      <input
        className="mt-1 block min-h-12 w-full rounded-md border border-border-strong bg-canvas p-3 text-[16px]"
        autoComplete="off"
        readOnly={!!commitment && (name === "commitment" || (!intro && name === "amount" && Boolean(initialAmount)))}
        value={values[name] ?? ""}
        onChange={(e) => {
          set({ ...values, [name]: name === "note" ? e.target.value : e.target.value.trim() });
          if (name === "id") show(undefined);
        }}
      />
    </label>
  );

  async function lookup(id: bigint) {
    const block = await client.getBlock();
    const args = { address: target, abi: escrow, args: [id] as const, blockNumber: block.number };
    const row = intro
      ? await client.readContract({ ...args, functionName: "getIntro" })
      : await client.readContract({ ...args, functionName: "getBounty" });
    if (!row.status) throw Error("No escrow found for that ID.");
    const recorded = "stake" in row ? row.commitment : row.needCommitment;
    if (commitment && recorded.toLowerCase() !== commitment.toLowerCase())
      throw Error("This ID belongs to another commitment.");
    if (commitment && initialAmount && "amount" in row && row.amount !== units(initialAmount, "bounty"))
      throw Error("Amount differs from this brief.");
    if (commitment) {
      try {
        localStorage.setItem(storageKey, String(id));
      } catch {
        /* Optional local shortcut. */
      }
    }
    let validator = "";
    if (intro && config) {
      validator = await client.readContract({
        address: getAddress(config),
        abi: parseAbi(["function validator() view returns (address)"]),
        functionName: "validator",
        blockNumber: block.number,
      });
    }
    return { row, id, now: block.timestamp, block: block.number, validator };
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    lock(true);
    notify("");
    try {
      await task();
    } catch (e) {
      notify(e instanceof Error ? e.message.slice(0, 320) : "Request failed. Check the explorer before retrying.");
    } finally {
      lock(false);
    }
  }

  async function send(label: string, data: Hex, approve = false, id?: bigint) {
    if (id && loaded && loaded.id === id) {
      const latest = await lookup(id);
      if (
        JSON.stringify(latest.row, (_, v) => (typeof v === "bigint" ? String(v) : v)) !==
        JSON.stringify(loaded.row, (_, v) => (typeof v === "bigint" ? String(v) : v))
      ) {
        show(latest);
        throw Error("Escrow changed. Review the current state before signing.");
      }
    }
    if (!active || !address) throw Error("Connect your wallet on Arc Testnet.");
    const to = approve ? ARC_USDC : target;
    if (
      !window.confirm(
        [label, "Arc Testnet · test USDC", "From " + address, "Escrow " + target, "Gas is paid in USDC."].join("\n"),
      )
    )
      return;
    track(undefined);
    notify("Checking transaction…");
    const token = await client.readContract({ address: target, abi: escrow, functionName: "usdc" });
    if (getAddress(token) !== getAddress(ARC_USDC)) throw Error("Unexpected settlement token.");
    const simulation = await client.call({ account: address, to, data });
    if (approve && simulation.data && BigInt(simulation.data) === 0n) throw Error("Token approval refused.");
    notify("Confirm in your wallet.");
    const tx = await sendTransactionAsync({ account: address, chainId: arcTestnet.id, to, data });
    track(tx);
    notify("Submitted. Waiting for Arc confirmation…");
    const receipt = await client.waitForTransactionReceipt({ hash: tx, timeout: 90000 });
    if (receipt.transactionHash !== tx) throw Error("Transaction replaced. Check the wallet and reload the escrow.");
    if (receipt.status !== "success") throw Error("Transaction reverted.");
    void fetch("/api/sync/tx", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ hash: tx }),
    }).catch(() => undefined);
    if (approve) {
      notify("Approval confirmed. Funding requires another signature.");
      return;
    }
    if (!id) {
      const events = parseEventLogs({
        abi: escrow,
        logs: receipt.logs.filter((l) => getAddress(l.address) === target),
      });
      const opened = events.find((e) => e.eventName === (intro ? "IntroOpened" : "BountyPosted"));
      if (!opened) throw Error("Opening event missing. Inspect the transaction before retrying.");
      id = opened.args.id;
    }
    set({ ...values, id: String(id) });
    show(undefined);
    try {
      show(await lookup(id));
      notify("Confirmed on Arc Testnet. Share the escrow ID with the other participants.");
    } catch {
      notify("Transaction confirmed. Reload ID " + id + " to refresh the state.");
    }
  }

  async function fund(approve: boolean) {
    if (!address) return;
    const amount = units(values.amount, kind);
    if (commitment && (values.commitment !== commitment || (!intro && initialAmount && values.amount !== initialAmount)))
      throw Error("Keep the original brief and amount.");
    if (commitment && values.id)
      throw Error("Verify the existing escrow before starting a separate one. Clear its ID to continue.");
    const digest = values.commitment;
    if (!isHex(digest) || digest.length !== 66 || digest === zeroHash)
      throw Error("Provide a nonzero 32-byte commitment.");
    if (approve)
      return send(
        "Approve " + money(amount) + " for this escrow",
        encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [target, amount] }),
        true,
      );
    const ttl = 86400n;
    const data = intro
      ? encodeFunctionData({
          abi: escrow,
          functionName: "openIntro",
          args: [
            participant(values.recipient, address),
            tokenId(values.mine),
            tokenId(values.theirs),
            digest,
            amount,
            ttl,
          ],
        })
      : encodeFunctionData({ abi: escrow, functionName: "postBounty", args: [digest, amount, ttl] });
    await send(
      "Lock " +
        money(amount) +
        " for up to 24h before expiry. " +
        (intro
          ? "Recipient " + values.recipient + ". A spam dispute may extend the hold."
          : "Both participants must confirm to release payment."),
      data,
    );
  }

  function details({ row, id, now, block, validator }: NonNullable<typeof loaded>) {
    const expired = row.expiresAt <= now;
    const mine = (a: string) => a.toLowerCase() === address?.toLowerCase();
    const action = (
      name:
        | "acceptAgentFit"
        | "accept"
        | "decline"
        | "markSpam"
        | "disputeSpam"
        | "finalizeSpam"
        | "expireDispute"
        | "syncValidation"
        | "expire"
        | "cancel"
        | "confirmMatch"
        | "refundExpired",
      label: string,
    ) => (
      <button
        className={button}
        disabled={!active}
        onClick={() =>
          run(() =>
            send(
              label + " · " + kind + " #" + id,
              encodeFunctionData({ abi: escrow, functionName: name, args: [id] }),
              false,
              id,
            ),
          )
        }
      >
        {label}
      </button>
    );
    return (
      <section className="mt-5 space-y-3 break-words rounded-lg bg-brand-tint p-4 text-sm sm:p-5">
        <h2 className="text-xl">
          {(intro ? introStates : bountyStates)[row.status]} · #{String(id)}
        </h2>
        <p>
          Block {String(block)} · Expires {date(row.expiresAt)}
        </p>
        {"stake" in row ? (
          <>
            <p>
              Stake {money(row.stake)} · Held penalty {money(row.slashHeld)}
            </p>
            <p>
              Requester <span title={row.requester}>{middle(row.requester)}</span>
              <br />
              Recipient <span title={row.recipient}>{middle(row.recipient)}</span>
              <br />
              Commitment <span title={row.commitment}>{middle(row.commitment)}</span>
            </p>
            {row.disputeDeadline > 0n && <p>Dispute deadline {date(row.disputeDeadline)}</p>}
            <div className="flex flex-wrap gap-2">
              {row.status === 1 && expired && action("expire", "Refund expired stake")}
              {row.status === 1 && !expired && mine(row.recipient) && (
                <>
                  {row.agentAccepted ? (
                    <>
                      {action("accept", "Accept and refund")}
                      {action("decline", "Decline and refund")}
                    </>
                  ) : (
                    action("acceptAgentFit", "Confirm agent fit")
                  )}
                  {action("markSpam", row.agentAccepted ? "Mark spam as decline" : "Mark spam · penalty possible")}
                </>
              )}
              {row.status === 4 &&
                row.slashHeld > 0n &&
                (now >= row.disputeDeadline
                  ? action("finalizeSpam", "Finalize penalty")
                  : mine(row.requester) && action("disputeSpam", "Dispute penalty"))}
              {row.status === 6 && now >= row.disputeDeadline && action("expireDispute", "Refund unresolved dispute")}
              {row.status === 6 && validator && mine(validator) && (
                <>
                  <button
                    className={button}
                    disabled={!active}
                    onClick={() =>
                      run(() =>
                        send(
                          "Uphold dispute · intro #" + id,
                          encodeFunctionData({ abi: escrow, functionName: "resolveDispute", args: [id, true] }),
                          false,
                          id,
                        ),
                      )
                    }
                  >
                    Uphold dispute
                  </button>
                  <button
                    className={button}
                    disabled={!active}
                    onClick={() =>
                      run(() =>
                        send(
                          "Overturn dispute · intro #" + id,
                          encodeFunctionData({ abi: escrow, functionName: "resolveDispute", args: [id, false] }),
                          false,
                          id,
                        ),
                      )
                    }
                  >
                    Overturn dispute
                  </button>
                  {action("syncValidation", "Sync validation")}
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <p>
              Funded {money(row.amount)} · Fee {row.feeBps / 100}% · Net payout{" "}
              {money(row.amount - (row.amount * BigInt(row.feeBps)) / 10000n)}
            </p>
            <p>
              Poster <span title={row.poster}>{middle(row.poster)}</span> {row.posterConfirmed && "✓"}
              <br />
              Brief commitment <span title={row.needCommitment}>{middle(row.needCommitment)}</span>
            </p>
            {row.status >= 2 && row.status !== 4 && (
              <p>
                Connector <span title={row.connector}>{middle(row.connector)}</span>
                <br />
                Counterparty{" "}
                {row.counterparty === zeroAddress ? (
                  "Waiting for the poster"
                ) : (
                  <span title={row.counterparty}>{middle(row.counterparty)}</span>
                )}{" "}
                {row.counterpartyConfirmed && "✓"}
                <br />
                Match commitment <span title={row.matchCommitment}>{middle(row.matchCommitment)}</span>
              </p>
            )}
            {expired && (row.status === 1 || row.status === 2) && action("refundExpired", "Refund expired bounty")}
            {!expired &&
              row.status === 1 &&
              (mine(row.poster) ? (
                action("cancel", "Cancel and refund")
              ) : (
                <>
                  {field("note", "Private match description · only its hash goes on chain")}
                  <button
                    className={button}
                    disabled={!active}
                    onClick={() =>
                      run(async () => {
                        if (!values.note?.trim() || !address) throw Error("Enter a match description.");
                        await send(
                          "Submit match for bounty #" + id,
                          encodeFunctionData({
                            abi: escrow,
                            functionName: "submitMatch",
                            args: [id, keccak256(toBytes(values.note))],
                          }),
                          false,
                          id,
                        );
                      })
                    }
                  >
                    Submit match
                  </button>
                </>
              ))}
            {!expired && row.status === 2 && mine(row.poster) && !row.posterConfirmed && (
              <>
                {field("party", "Counterparty wallet you are accepting")}
                <button
                  className={button}
                  disabled={!active}
                  onClick={() =>
                    run(async () => {
                      if (!address) throw Error("Connect your wallet on Arc Testnet.");
                      const party = participant(values.party, address);
                      if (party.toLowerCase() === row.connector.toLowerCase())
                        throw Error("The counterparty cannot be the connector.");
                      await send(
                        "Accept " + party + " as counterparty for bounty #" + id,
                        encodeFunctionData({
                          abi: escrow,
                          functionName: "acceptCounterparty",
                          args: [id, party],
                        }),
                        false,
                        id,
                      );
                    })
                  }
                >
                  Accept counterparty
                </button>
              </>
            )}
            {!expired &&
              row.status === 2 &&
              mine(row.counterparty) &&
              !row.counterpartyConfirmed &&
              action("confirmMatch", "Confirm match · may release payment")}
          </>
        )}
      </section>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-[32px] font-medium leading-tight tracking-[-0.03em]">Arc Testnet escrow</h1>
      <p>
        Test USDC only. These wallet actions are separate from inbox decisions and the offchain board. Keep the escrow
        ID to resume later.
      </p>
      <div className="flex flex-wrap gap-2">
        {["bounty", "intro"].map((k) => (
          <Link
            className={`inline-flex min-h-12 items-center ${kind === k ? "font-bold underline" : "text-brand"}`}
            key={k}
            href={"/escrow?kind=" + k}
          >
            {k === "intro" ? "Intro deposits" : "Rewards"}
          </Link>
        ))}
      </div>
      <a
        className="inline-flex min-h-12 items-center font-mono text-sm text-brand underline"
        href={explorerAddress(target)}
        target="_blank"
        rel="noreferrer"
        title={target}
      >
        {middle(target)}
      </a>
      {!active && <p>Connect an Arc Testnet wallet to sign. Anyone can look up a record.</p>}
      <fieldset disabled={busy} className="space-y-5">
        <section className="rounded-xl border border-border-subtle bg-surface p-5">
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
            {field("id", "Existing " + kind + " ID")}
            <button
              className={button}
              onClick={() =>
                run(async () => {
                  show(undefined);
                  show(await lookup(tokenId(values.id)));
                })
              }
            >
              Refresh
            </button>
          </div>
          {loaded && details(loaded)}
        </section>
        <details
          open={Boolean(commitment) && !loaded}
          className="rounded-xl border border-border-subtle bg-surface p-5"
        >
          <summary className="flex min-h-12 cursor-pointer items-center font-medium">Fund a new {kind} · 24 hours</summary>
          <div className="mt-4 space-y-4">
            {field("amount", "Test USDC")}
            {field("commitment", "Commitment hash from Pairc")}
            {intro && (
              <>
                {field("recipient", "Recipient wallet")}
                {field("mine", "Your ERC-8004 agent ID")}
                {field("theirs", "Recipient ERC-8004 agent ID")}
                <p>
                  A spam decision before agent consent can cost up to the full stake. Check the dispute deadline on
                  chain.
                </p>
              </>
            )}
            <p>
              Approval sets a spending allowance. Funding locks the selected amount. Expired funds require a refund
              transaction.
            </p>
            <div className="flex flex-wrap gap-3">
              {[true, false].map((approve) => (
                <button
                  key={String(approve)}
                  disabled={!active}
                  className={button}
                  onClick={() => run(() => fund(approve))}
                >
                  {approve ? "1. Approve exact amount" : "2. Fund escrow"}
                </button>
              ))}
            </div>
          </div>
        </details>
      </fieldset>
      <div role="status" className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] break-words rounded-lg bg-canvas text-sm lg:bottom-4">
        {notice}
        {hash && (
          <a className="inline-flex min-h-12 items-center text-brand underline" target="_blank" rel="noreferrer" href={explorerTx(hash)}>
            View transaction ↗
          </a>
        )}
      </div>
    </div>
  );
}
