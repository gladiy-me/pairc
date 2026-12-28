import { ExplorerTx } from "@/components/ExplorerLink";

export function OnchainStatus({
  label,
  txHash,
}: {
  label: string;
  txHash?: string;
}) {
  if (!label) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-arc-blue-tint px-2 py-0.5 text-[12px] text-arc-blue">{label}</span>
      {txHash ? <ExplorerTx hash={txHash} /> : null}
    </span>
  );
}
