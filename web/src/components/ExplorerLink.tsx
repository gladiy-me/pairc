import { explorerAddress, explorerTx, isAddress, isTxHash } from "@/lib/chain";
import { shortAddress, shortHash } from "@/lib/format";

export function ExplorerAddress({ address, label }: { address: string; label?: string }) {
  const text = label ?? shortAddress(address);
  if (!isAddress(address)) return <span className="font-mono tabular">{text}</span>;
  return (
    <a
      href={explorerAddress(address)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center font-mono tabular text-arc-blue hover:underline"
    >
      {text}
    </a>
  );
}

export function ExplorerTx({ hash }: { hash: string }) {
  const text = shortHash(hash);
  if (!isTxHash(hash)) return <span className="font-mono tabular">{text}</span>;
  return (
    <a
      href={explorerTx(hash)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-11 items-center font-mono tabular text-arc-blue hover:underline"
    >
      {text}
    </a>
  );
}
