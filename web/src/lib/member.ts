import { formatUnits } from "viem";
import type { MemberDeposit, OnchainIntroView, OnchainBountyView, OnchainReputationView } from "./chainIndex";
import type { Profile, Bounty, Proposal, ProposalStatus, Reputation } from "./types";
import { USDC_DECIMALS } from "./chain";
import { introEscrowHref } from "./escrowPrefill";

export type Me = {
  registrationTx?: string | null;
  viewer: { name: string; simulated: boolean; address?: string };
  profile: Profile | null;
  circleAddress: string | null;
  canProvision: boolean;
};
export type Match = Proposal & {
  other: Profile & {portrait?:import("viem").Hash};
  agentInterested?:boolean;
  needsConsent?:boolean;
  shared?:boolean;
  myStatus: ProposalStatus;
  theirStatus: ProposalStatus;
  myRationale: string;
  canDispute: boolean;
  revealedContact: string | null;
  onchain: OnchainIntroView | null;
};
export type Reward = Bounty & { onchain: OnchainBountyView | null };
export type RecordRow = Reputation & { onchain: OnchainReputationView | null };
export type Connection = { id: string; name?: string; clientName?: string; allowRespond: boolean };
export type Brief = Pick<Profile, "displayName" | "role" | "offer" | "seek" | "contact" | "agentId" | "conditions" | "externalAI">;
export const fields = [
  ["displayName", "Name", 80],
  ["role", "Role", 40],
  ["offer", "What you are building", 800],
  ["seek", "Who you want to meet", 800],
  ["contact", "Private contact", 120],
] as const;
export type Preferences = { stake: string; cap: string };
export function preferences(input: string | null): Preferences {
  let parsed;
  try {
    parsed = JSON.parse(input || "{}");
  } catch {
    parsed = null;
  }
  return {
    stake: ["5", "10", "25"].includes(parsed?.stake) ? parsed.stake : "5",
    cap: ["3", "5", "10"].includes(parsed?.cap) ? parsed.cap : "5",
  };
}
export function matchStatus({ myStatus: mine, theirStatus: theirs }: Pick<Match, "myStatus" | "theirStatus">) {
  if (mine === "spam" || theirs === "spam") return "Spam mark";
  if (mine === "declined" || theirs === "declined") return "Passed";
  if (mine === "pending") return "Pending";
  return theirs === "accepted" ? "Mutual yes" : "Waiting";
}
export type InboxEvent = { kind: "arrival" | "mutual"; id: string };
export function memberMatch(item: Match) {
  return !item.demo && !item.other.demo;
}

/** Compare successful inbox reads. Opening the page is not a new match. */
export function inboxEvent(previous: Match[] | undefined, current: Match[]): InboxEvent | null {
  if (!previous) return null;
  const known = new Map(previous.filter(memberMatch).map((item) => [item.id, matchStatus(item)]));
  let arrival: InboxEvent | null = null;
  for (const item of current) {
    if (!memberMatch(item)) continue;
    const status = matchStatus(item);
    if (status === "Mutual yes" && known.get(item.id) !== status) return { kind: "mutual", id: item.id };
    if (status === "Pending" && !known.has(item.id)) arrival ??= { kind: "arrival", id: item.id };
  }
  return arrival;
}

export function agentStatus(count: number | undefined, error: boolean, hasBrief: boolean, saving: boolean) {
  if (saving) return "Updating your brief…";
  if (!hasBrief) return "Waiting for your brief";
  if (error) return "Inbox unavailable";
  if (count === undefined) return "Checking introductions…";
  if (!count) return "No introductions to review";
  return count + (count === 1 ? " introduction" : " introductions") + " ready for review";
}
export function depositHref(item: Match, agentId: string, stake: string) {
  return introEscrowHref({
    commitment: item.commitment,
    amount: stake,
    recipient: item.other.wallet,
    mine: agentId,
    theirs: item.other.agentId,
  });
}
export function unitsHeld(row: MemberDeposit) {
  if (row.status === "pending") return BigInt(row.stake);
  if (row.status === "spam" || row.status === "spam_disputed") return BigInt(row.slashHeld);
  return 0n;
}
export function heldTotal(rows: MemberDeposit[]) {
  return rows.reduce((sum, d) => sum + (d.direction === "sent" ? unitsHeld(d) : 0n), 0n);
}
export function amount(units: bigint | string) {
  const [whole, decimal = ""] = formatUnits(BigInt(units), USDC_DECIMALS).split(".");
  return BigInt(whole).toLocaleString("en-US") + "." + decimal.padEnd(2, "0");
}
export function depositStatus(d: MemberDeposit) {
  switch (d.status) {
    case "pending":
      return "Locked";
    case "accepted":
      return "Released";
    case "declined":
    case "expired":
    case "spam_overturned":
      return "Refunded";
    case "spam_disputed":
      return "Disputed";
    case "spam":
      return unitsHeld(d) > 0n ? "Slash held" : "Slashed";
    default:
      return d.label || "Unknown";
  }
}
export function openReward(row: Reward) {
  return !row.demo && (row.onchain ? row.onchain.status === "funded" : row.status === "open");
}
