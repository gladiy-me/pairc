export type DisputeStatus = "" | "open" | "upheld" | "overturned";

/** Inbox proposals appear only after the recipient agent accepted the fit. */
export function recordedSpamStatus(agentAccepted: boolean): "declined" | "spam" {
  return agentAccepted ? "declined" : "spam";
}

export function canDisputeSpam(input: {
  myStatus: string;
  theirStatus: string;
  disputeStatus: string;
}): boolean {
  return input.theirStatus === "spam" && input.myStatus !== "spam" && input.disputeStatus === "";
}
