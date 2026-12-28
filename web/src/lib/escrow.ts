import { parseAbi, type Address, zeroAddress, getAddress } from "viem";

export const escrow = parseAbi([
  "function usdc() view returns (address)",
  "function getIntro(uint256) view returns ((address requester,address recipient,uint256 requesterAgentId,uint256 recipientAgentId,bytes32 commitment,uint128 stake,uint64 expiresAt,uint16 feeBps,uint8 status,bool agentAccepted,uint64 disputeDeadline,uint128 slashHeld,bytes32 disputeHash))",
  "function getBounty(uint256) view returns ((address poster,address connector,address counterparty,bytes32 needCommitment,bytes32 matchCommitment,uint128 amount,uint64 expiresAt,uint16 feeBps,bool posterConfirmed,bool counterpartyConfirmed,uint8 status))",
  "function openIntro(address,uint256,uint256,bytes32,uint256,uint64) returns (uint256)",
  "function postBounty(bytes32,uint256,uint64) returns (uint256)",
  "function submitMatch(uint256,bytes32)",
  "function acceptCounterparty(uint256,address)",
  "function confirmMatch(uint256)",
  "function cancel(uint256)",
  "function refundExpired(uint256)",
  "function acceptAgentFit(uint256)",
  "function accept(uint256)",
  "function decline(uint256)",
  "function markSpam(uint256)",
  "function disputeSpam(uint256)",
  "function finalizeSpam(uint256)",
  "function expireDispute(uint256)",
  "function resolveDispute(uint256,bool)",
  "function syncValidation(uint256)",
  "function expire(uint256)",
  "event IntroOpened(uint256 indexed id,address indexed requester,address indexed recipient,uint256 requesterAgentId,uint256 recipientAgentId,bytes32 commitment,uint256 stake,uint64 expiresAt)",
  "event BountyPosted(uint256 indexed id,address indexed poster,bytes32 needCommitment,uint256 amount,uint64 expiresAt)",
]);

export function participant(value: string, self: Address) {
  const account = getAddress(value);
  if (account === zeroAddress || account === getAddress(self)) throw Error("Enter a different wallet address.");
  return account;
}

export function tokenId(value: string) {
  if (!/^\d{1,78}$/.test(value) || BigInt(value) >= 2n ** 256n) throw Error("Enter a valid decimal ID.");
  return BigInt(value);
}

export const introStates = [
  "Missing",
  "Pending",
  "Accepted · refunded",
  "Declined · refunded",
  "Spam",
  "Expired · refunded",
  "Disputed",
  "Overturned · refunded",
];
export const bountyStates = [
  "Missing",
  "Funded",
  "Submitted",
  "Completed · paid",
  "Cancelled · refunded",
  "Expired · refunded",
];
