import Link from "next/link";

export function SettlementNote({
  kind,
  commitment,
  amount,
  demo,
  indexed = false,
}: {
  kind: "intro" | "bounty";
  commitment: string;
  amount?: string;
  demo: boolean;
  indexed?: boolean;
}) {
  const params = new URLSearchParams({ kind, commitment });
  if (amount) params.set("amount", amount);
  return (
    <div className="mt-2 text-sm text-ink-secondary">
      <p>
        {demo
          ? "Example only. No USDC moves."
          : indexed
            ? "Recorded on Arc Testnet. Open escrow to act on this record."
            : "Saved here first. Check the escrow ID for payment status."}
      </p>
      {!demo && (
        <Link className="inline-flex min-h-12 items-center text-brand underline" href={"/escrow?" + params}>
          Open escrow
        </Link>
      )}
    </div>
  );
}
