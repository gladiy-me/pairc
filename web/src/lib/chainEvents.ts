import { parseAbi, parseEventLogs, type Hex, type Log } from "viem";

/** Full event ABIs from contracts/src. Names must match the Solidity events. */
export const introEscrowEvents = parseAbi([
  "event IntroOpened(uint256 indexed introId,address indexed requester,address indexed recipient,uint256 requesterAgentId,uint256 recipientAgentId,bytes32 commitment,uint256 stake,uint64 expiresAt)",
  "event AgentFitAccepted(uint256 indexed introId,uint256 indexed recipientAgentId)",
  "event IntroAccepted(uint256 indexed introId)",
  "event IntroDeclined(uint256 indexed introId)",
  "event RecipientOverrodeAgent(uint256 indexed introId,address indexed recipient)",
  "event IntroMarkedSpam(uint256 indexed introId,uint256 slashedAmount,uint256 refundedAmount)",
  "event SpamMarkRateLimited(uint256 indexed introId,address indexed recipient)",
  "event SpamDisputed(uint256 indexed introId,bytes32 indexed requestHash,address indexed validator)",
  "event SpamFinalized(uint256 indexed introId,uint256 slashedAmount)",
  "event SpamDisputeResolved(uint256 indexed introId,bool upheld)",
  "event IntroExpired(uint256 indexed introId)",
  "event FeesClaimed(address indexed treasury,uint256 amount)",
]);

export const bountyEscrowEvents = parseAbi([
  "event BountyPosted(uint256 indexed bountyId,address indexed poster,bytes32 needCommitment,uint256 amount,uint64 expiresAt)",
  "event MatchSubmitted(uint256 indexed bountyId,address indexed connector,bytes32 matchCommitment)",
  "event CounterpartyAccepted(uint256 indexed bountyId,address indexed poster,address indexed counterparty)",
  "event MatchConfirmed(uint256 indexed bountyId,address indexed confirmer)",
  "event BountyCompleted(uint256 indexed bountyId,address indexed connector,uint256 payout,uint256 fee)",
  "event BountyCancelled(uint256 indexed bountyId)",
  "event BountyExpired(uint256 indexed bountyId)",
  "event FeesClaimed(address indexed treasury,uint256 amount)",
]);

export const reputationEvents = parseAbi([
  "event RecorderSet(address indexed recorder)",
  "event OutcomeRecorded(uint256 indexed agentId,address indexed counterparty,uint8 outcome,bytes32 indexed introCommitment,bool erc8004Posted)",
  "event MarkerFaultRecorded(uint256 indexed agentId,address indexed counterparty,bytes32 indexed introCommitment)",
]);

export const INTRO_STATUSES = [
  "pending",
  "accepted",
  "declined",
  "spam",
  "expired",
  "spam_disputed",
  "spam_overturned",
] as const;

export const BOUNTY_STATUSES = ["funded", "submitted", "completed", "cancelled", "expired"] as const;

export const INTRO_OUTCOMES = ["accepted", "declined", "spam", "expired"] as const;

export type IntroStatus = (typeof INTRO_STATUSES)[number];
export type BountyStatus = (typeof BOUNTY_STATUSES)[number];
export type IntroOutcomeName = (typeof INTRO_OUTCOMES)[number];

export type ChainLog = {
  address: string;
  topics: readonly Hex[];
  data: Hex;
  transactionHash: Hex | null;
  logIndex: number | null;
  blockNumber: bigint | null;
  blockHash: Hex | null;
};

export type DecodedChainEvent = {
  contractAddress: string;
  eventName: string;
  txHash: string;
  logIndex: number;
  blockNumber: number;
  blockHash: string;
  args: Record<string, string | boolean>;
};

export const introStatusLabel: Record<string, string> = {
  pending: "Stake locked",
  accepted: "Accepted · refunded",
  declined: "Declined · refunded",
  spam: "Spam · slash held",
  expired: "Expired · refunded",
  spam_disputed: "Spam disputed",
  spam_overturned: "Overturned · refunded",
};

export const bountyStatusLabel: Record<string, string> = {
  funded: "Funded",
  submitted: "Match submitted",
  completed: "Completed · paid",
  cancelled: "Cancelled · refunded",
  expired: "Expired · refunded",
};

function stringifyArg(value: unknown): string | boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value;
  return String(value ?? "");
}

function normalizeArgs(args: Record<string, unknown> | undefined): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  if (!args) return out;
  for (const [key, value] of Object.entries(args)) {
    if (/^\d+$/.test(key)) continue;
    out[key] = stringifyArg(value);
  }
  return out;
}

function asLog(log: ChainLog): Log {
  return log as unknown as Log;
}

export function decodeContractLogs(
  logs: ChainLog[],
  contracts: { introEscrow: string; bountyEscrow: string; paircReputation: string },
): DecodedChainEvent[] {
  const intro = contracts.introEscrow.toLowerCase();
  const bounty = contracts.bountyEscrow.toLowerCase();
  const reputation = contracts.paircReputation.toLowerCase();
  const decoded: DecodedChainEvent[] = [];

  for (const log of logs) {
    if (!log.transactionHash || log.logIndex == null || log.blockNumber == null) continue;
    const address = log.address.toLowerCase();
    let events: ReturnType<typeof parseEventLogs> = [];
    try {
      if (address === intro) {
        events = parseEventLogs({ abi: introEscrowEvents, logs: [asLog(log)] });
      } else if (address === bounty) {
        events = parseEventLogs({ abi: bountyEscrowEvents, logs: [asLog(log)] });
      } else if (address === reputation) {
        events = parseEventLogs({ abi: reputationEvents, logs: [asLog(log)] });
      }
    } catch {
      continue;
    }
    const event = events[0] as { eventName?: string; args?: Record<string, unknown> } | undefined;
    if (!event?.eventName) continue;
    decoded.push({
      contractAddress: address,
      eventName: event.eventName,
      txHash: log.transactionHash.toLowerCase(),
      logIndex: log.logIndex,
      blockNumber: Number(log.blockNumber),
      blockHash: (log.blockHash ?? "0x").toLowerCase(),
      args: normalizeArgs(event.args),
    });
  }

  return decoded.sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex);
}

export function outcomeName(value: string | boolean | undefined): IntroOutcomeName | "" {
  const index = Number(value);
  return INTRO_OUTCOMES[index] ?? "";
}

