import Link from "next/link";

export function SettlementNote({
  kind,
  commitment,
  amount,
  demo,
}: {
  kind: "intro" | "bounty";
  commitment: string;
  amount?: string;
  demo: boolean;
}) {
  const params = new URLSearchParams({ kind, commitment });
  if (amount) params.set("amount", amount);
  return (
    <div className="mt-2 text-sm text-ink-secondary">
      <p>
        {demo ? "Sample only. No USDC moves." : "Offchain record. Check the escrow ID separately for payment status."}
      </p>
      {!demo && (
        <Link className="inline-flex min-h-11 items-center text-brand underline" href={"/escrow?" + params}>
          Review on Arc Testnet ↗
        </Link>
      )}
    </div>
  );
}
