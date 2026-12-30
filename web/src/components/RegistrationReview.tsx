"use client";

import { Modal } from "./Modal";
import { gasAmount, messages, type FeeReview } from "@/lib/registrationFee";
import { shortAddress } from "@/lib/format";

type Props = {
  review: FeeReview;
  busy: boolean;
  onClose: () => void;
  onContinue: () => void;
};

export function RegistrationReview({ review, busy, onClose, onContinue }: Props) {
  const { address, issue, quote } = review;
  return (
    <Modal
      title="Agent registration"
      close={() => {
        if (!busy) onClose();
      }}
    >
      <div className="p-6 text-left">
        <div className="font-mono text-sm text-brand">Arc Testnet / {shortAddress(address)}</div>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight">Agent registration</h2>
        <div aria-live="polite">
          {review.increased && (
            <p className="mt-3 text-sm text-signal-terracotta">
              The maximum fee went up. Review the new amount before continuing.
            </p>
          )}
          {quote && (
            <dl className="my-5 space-y-3 text-sm">
              {(
                [
                  ["Balance", quote.balance],
                  ["Estimated gas fee", quote.fee],
                  ["Max gas fee", quote.maximum],
                ] as const
              ).map(([label, amount]) => (
                <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                  <dt>{label}</dt>
                  <dd className="break-all font-mono">{gasAmount(amount)}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-3 text-sm leading-6 text-ink-secondary">
            {issue
              ? messages[issue]
              : "One public transaction permanently links this agent to your profile. Review the final fee in your wallet."}
          </p>
        </div>
        {(!issue || issue === "funds" || issue === "estimate") && (
          <a
            className="inline-flex min-h-11 items-center text-sm text-brand underline underline-offset-4"
            href="https://faucet.circle.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Get test USDC from Circle ↗
          </a>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="min-h-12 flex-1 rounded-xl bg-brand px-4 font-medium text-white disabled:opacity-60"
            disabled={busy}
            onClick={onContinue}
          >
            {busy ? "Checking Arc…" : issue ? "Check again" : "Continue to wallet"}
          </button>
          <button type="button" className="min-h-12 px-2 text-sm" disabled={busy} onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
