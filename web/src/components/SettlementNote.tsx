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
          ? "Sample only. No USDC moves."
          : indexed
            ? "Indexed from Arc Testnet. Open the escrow desk to act on this record."
            : "Offchain record. Check the escrow ID separately for payment status."}
      </p>
      {!demo && (
        <Link className="inline-flex min-h-11 items-center text-brand underline" href={"/escrow?" + params}>
          Review on Arc Testnet ↗
        </Link>
      )}
    </div>
  );
}
