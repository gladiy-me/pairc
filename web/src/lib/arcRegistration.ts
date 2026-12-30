import { createPublicClient, http, parseEventLogs, type Hash, type TransactionReceipt } from "viem";
import { ARC_IDENTITY, arcTestnet } from "./chain";
import { registration } from "./portrait";
import { identityRegistryAbi } from "./identity";
import { confirmations, rpcUrl } from "./chainSync";
import { sql } from "./db";
import { readSessionAddress } from "./session";

export type ArcProof = { tx: Hash; id: string };

export async function signedWallet(request: Request, key: string) {
  const wallet = await readSessionAddress(request);
  return wallet && key === "wallet:" + wallet ? wallet : null;
}

// A saved ID, an ERC-721 transfer and a signature for login are not registrations.
export function registeredAgent(receipt: TransactionReceipt, tx: Hash, wallet: string) {
  if (
    receipt.status !== "success" ||
    receipt.transactionHash.toLowerCase() !== tx ||
    receipt.from.toLowerCase() !== wallet ||
    receipt.to?.toLowerCase() !== ARC_IDENTITY.toLowerCase()
  )
    return null;
  const logs = parseEventLogs({
    abi: [registration],
    strict: true,
    logs: receipt.logs.filter(
      (l) =>
        !l.removed &&
        l.address.toLowerCase() === ARC_IDENTITY.toLowerCase() &&
        l.transactionHash?.toLowerCase() === tx &&
        l.blockHash === receipt.blockHash,
    ),
  });
  if (logs.length !== 1 || logs[0].args.owner.toLowerCase() !== wallet) return null;
  return logs[0].args.agentId;
}

export async function verifyArc(tx: Hash, wallet: string): Promise<ArcProof | null> {
  const client = createPublicClient({ chain: arcTestnet, transport: http(rpcUrl(), { timeout: 4500, retryCount: 0 }) });
  const [chain, receipt, height] = await Promise.all([
    client.getChainId(),
    client.getTransactionReceipt({ hash: tx }),
    client.getBlockNumber(),
  ]);
  if (chain !== arcTestnet.id || height < receipt.blockNumber + BigInt(Math.max(2, confirmations()) - 1))
    throw Error("Waiting for Arc");
  const token = registeredAgent(receipt, tx, wallet);
  if (token === null) return null;
  const [block, owner] = await Promise.all([
    client.getBlock({ blockNumber: receipt.blockNumber }),
    client.readContract({ address: ARC_IDENTITY, abi: identityRegistryAbi, functionName: "ownerOf", args: [token] }),
  ]);
  if (block.hash !== receipt.blockHash || owner.toLowerCase() !== wallet) return null;
  return { tx, id: token.toString() };
}

export async function bindRegistration(owner: string, profile: string, proof: ArcProof) {
  try {
    const rows = await sql(
      `
      update profiles set registration_tx=$3, agent_id=$4,
        contact_rev=contact_rev+case when agent_id<>$4 then 1 else 0 end
      where owner_key=$1 and public_id=$2::uuid and not demo
        and (registration_tx is null or (registration_tx=$3 and agent_id=$4))
        and not exists(select from genesis_members where (registration_tx=$3 or agent_id=$4)
          and profile_id is distinct from profiles.id)
      returning id`,
      [owner, profile, proof.tx, proof.id],
    );
    return rows.length === 1;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return false;
    throw e;
  }
}
