import Link from "next/link";
import { introEscrowHref } from "@/lib/escrowPrefill";

export function SettlementNote({
  kind,
  commitment,
  amount,
  demo,
  indexed = false,
  recipient,
  mine,
  theirs,
  status,
}: {
  kind: "intro" | "bounty";
  commitment: string;
  amount?: string;
  demo: boolean;
  indexed?: boolean;
  recipient?: string;
  mine?: string;
  theirs?: string;
  status?: string;
}) {
  const href =
    kind === "intro"
      ? introEscrowHref({ commitment, amount, recipient, mine, theirs })
      : `/escrow?${new URLSearchParams({ kind, commitment, ...(amount ? { amount } : {}) }).toString()}`;
  return (
    <div className="mt-2 text-sm text-ink-secondary">
      <p>
        {demo
          ? "Example only. No USDC moves."
          : indexed
            ? `Recorded on Arc Testnet${status ? ` · ${status}` : ""}. Open escrow to act on this record.`
            : "Saved here first. Lock a refundable USDC deposit on Arc to continue."}
      </p>
      {!demo && (
        <Link
          className={`inline-flex min-h-12 items-center ${indexed ? "text-brand underline" : "rounded-full bg-brand px-4 font-medium text-white"}`}
          href={href}
        >
          {indexed ? "Open escrow" : kind === "intro" ? "Lock deposit on Arc" : "Open escrow"}
        </Link>
      )}
    </div>
  );
}
