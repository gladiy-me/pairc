import { createPublicClient, http, type Hex } from "viem";
import { arcTestnet, isTxHash } from "./chain";
import { decodeContractLogs, type ChainLog, type DecodedChainEvent } from "./chainEvents";
import { deleteEventsAfter, ingestDecodedEvents, linkRecords, rebuildState } from "./chainIndex";
import { sql } from "./db";
import { readDeployments } from "./deployments";
import arcDeployments from "./deployments.arc.json";

/** Arc testnet eth_getLogs rejects ranges larger than 10,000 blocks. Stay well under that. */
export const LOG_RANGE = 2000;
export const DEFAULT_CONFIRMATIONS = 3;
export const REORG_WINDOW = 32;
export const MAX_CHUNKS_PER_RUN = 40;

export type DeployBlocks = {
  introEscrow: number;
  bountyEscrow: number;
  paircReputation: number;
};

export function deployBlocks(): DeployBlocks {
  const blocks = (arcDeployments as { deployBlocks?: Partial<DeployBlocks> }).deployBlocks ?? {};
  return {
    introEscrow: Number(blocks.introEscrow ?? 0),
    bountyEscrow: Number(blocks.bountyEscrow ?? 0),
    paircReputation: Number(blocks.paircReputation ?? 0),
  };
}

export function rpcUrl(): string {
  return process.env.PAIRC_RPC_URL?.trim() || "https://rpc.testnet.arc.io";
}

export function confirmations(): number {
  const raw = Number(process.env.CHAIN_SYNC_CONFIRMATIONS ?? DEFAULT_CONFIRMATIONS);
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : DEFAULT_CONFIRMATIONS;
}

export function publicClient() {
  return createPublicClient({
    chain: arcTestnet,
    transport: http(rpcUrl()),
  });
}

type CursorRow = {
  contract_address: string;
  last_block: string | number;
  last_block_hash: string;
};

type TrackedContract = {
  key: keyof DeployBlocks;
  address: string;
  deployBlock: number;
};

function trackedContracts(): TrackedContract[] {
  const deployments = readDeployments();
  const blocks = deployBlocks();
  const rows: TrackedContract[] = [
    { key: "introEscrow", address: deployments.introEscrow.toLowerCase(), deployBlock: blocks.introEscrow },
    { key: "bountyEscrow", address: deployments.bountyEscrow.toLowerCase(), deployBlock: blocks.bountyEscrow },
    { key: "paircReputation", address: deployments.paircReputation.toLowerCase(), deployBlock: blocks.paircReputation },
  ];
  return rows.filter((row) => row.address && row.deployBlock > 0);
}

async function readCursor(address: string): Promise<CursorRow | null> {
  const rows = await sql<CursorRow>("select * from chain_cursors where contract_address = $1", [address]);
  return rows[0] ?? null;
}

async function writeCursor(address: string, lastBlock: number, lastBlockHash: string): Promise<void> {
  await sql(
    `insert into chain_cursors (contract_address, last_block, last_block_hash, updated_at)
     values ($1,$2,$3,now())
     on conflict (contract_address) do update set
       last_block = excluded.last_block,
       last_block_hash = excluded.last_block_hash,
       updated_at = now()`,
    [address, lastBlock, lastBlockHash],
  );
}

function asChainLog(log: {
  address: string;
  topics: readonly Hex[];
  data: Hex;
  transactionHash: Hex | null;
  logIndex: number | null;
  blockNumber: bigint | null;
  blockHash: Hex | null;
}): ChainLog {
  return log;
}

export async function syncConfirmedRange(): Promise<{
  head: number;
  confirmed: number;
  inserted: number;
  contracts: Array<{ address: string; fromBlock: number; toBlock: number; logs: number }>;
}> {
  const client = publicClient();
  const latest = Number(await client.getBlockNumber());
  const confirmed = Math.max(0, latest - confirmations());
  const contracts = trackedContracts();
  const deployments = readDeployments();
  let inserted = 0;
  const progress: Array<{ address: string; fromBlock: number; toBlock: number; logs: number }> = [];

  for (const contract of contracts) {
    const cursor = await readCursor(contract.address);
    let fromBlock = cursor ? Number(cursor.last_block) + 1 : contract.deployBlock;

    if (cursor && Number(cursor.last_block) >= contract.deployBlock) {
      const stored = Number(cursor.last_block);
      try {
        const block = await client.getBlock({ blockNumber: BigInt(stored) });
        if (cursor.last_block_hash && block.hash && block.hash.toLowerCase() !== cursor.last_block_hash.toLowerCase()) {
          const rewind = Math.max(contract.deployBlock - 1, stored - REORG_WINDOW);
          await deleteEventsAfter(rewind);
          await rebuildState();
          await linkRecords();
          fromBlock = rewind + 1;
        }
      } catch {
        const rewind = Math.max(contract.deployBlock - 1, stored - REORG_WINDOW);
        await deleteEventsAfter(rewind);
        await rebuildState();
        await linkRecords();
        fromBlock = rewind + 1;
      }
    }

    if (fromBlock > confirmed) {
      progress.push({ address: contract.address, fromBlock, toBlock: confirmed, logs: 0 });
      continue;
    }

    let cursorBlock = fromBlock - 1;
    let logsSeen = 0;
    let chunks = 0;
    while (cursorBlock < confirmed && chunks < MAX_CHUNKS_PER_RUN) {
      const start = cursorBlock + 1;
      const end = Math.min(confirmed, start + LOG_RANGE - 1);
      const logs = await client.getLogs({
        address: contract.address as Hex,
        fromBlock: BigInt(start),
        toBlock: BigInt(end),
      });
      const decoded = decodeContractLogs(logs.map(asChainLog), deployments);
      const result = await ingestDecodedEvents(decoded);
      inserted += result.inserted;
      logsSeen += logs.length;
      const endBlock = await client.getBlock({ blockNumber: BigInt(end) });
      await writeCursor(contract.address, end, (endBlock.hash ?? "0x").toLowerCase());
      cursorBlock = end;
      chunks += 1;
    }
    progress.push({ address: contract.address, fromBlock, toBlock: cursorBlock, logs: logsSeen });
  }

  return { head: latest, confirmed, inserted, contracts: progress };
}

export async function syncTransaction(hash: string): Promise<{
  hash: string;
  inserted: number;
  events: number;
  blockNumber: number;
}> {
  if (!isTxHash(hash)) throw new Error("Enter a transaction hash.");
  const client = publicClient();
  const receipt = await client.getTransactionReceipt({ hash: hash as Hex }).catch(() => null);
  if (!receipt) throw new Error("Transaction is not on Arc yet.");
  if (receipt.status !== "success") throw new Error("Transaction reverted.");

  const deployments = readDeployments();
  const known = new Set(
    [deployments.introEscrow, deployments.bountyEscrow, deployments.paircReputation]
      .filter(Boolean)
      .map((value) => value.toLowerCase()),
  );
  const logs = receipt.logs.filter((log) => known.has(log.address.toLowerCase())).map(asChainLog);
  const decoded: DecodedChainEvent[] = decodeContractLogs(logs, deployments);
  const result = await ingestDecodedEvents(decoded);
  return {
    hash: hash.toLowerCase(),
    inserted: result.inserted,
    events: decoded.length,
    blockNumber: Number(receipt.blockNumber),
  };
}
