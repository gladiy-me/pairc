export type Locale = "en";

export type Profile = {
  publicId?:string;
  contactRev?:number;
  externalAI?:boolean;
  conditions?: import("./fit").Conditions;
  matchRev?: number;
  id: string;
  ownerKey: string;
  displayName: string;
  role: string;
  offer: string;
  seek: string;
  contact: string;
  wallet: string;
  agentId: string;
  locale: Locale;
  demo: boolean;
};

export type ProposalStatus = "pending" | "accepted" | "declined" | "spam";

export type DisputeStatus = "" | "open" | "upheld" | "overturned";

export type Proposal = {
  id: string;
  profileA: string;
  profileB: string;
  scoreA: number;
  scoreB: number;
  rationaleA: string;
  rationaleB: string;
  providerA: string;
  providerB: string;
  commitment: string;
  statusA: ProposalStatus;
  statusB: ProposalStatus;
  demo: boolean;
  agentAccepted: boolean;
  overrodeAgent: boolean;
  disputeStatus: DisputeStatus;
};

export type MatchScore = {
  score: number;
  rationale: string;
  wouldAccept: boolean;
  provider?: string;
  fallback?: boolean;
};

export type MatchReputation = {
  accepted: number;
  declined: number;
  spam: number;
  expired: number;
  uniqueCounterparties: number;
};

export type Bounty = {
  id: string;
  ownerKey: string;
  posterProfile: string;
  brief: string;
  needCommitment: string;
  amountUsdc: string;
  status: string;
  connectorName: string;
  matchSummary: string;
  demo: boolean;
};

export type Reputation = {
  profileId: string;
  accepted: number;
  declined: number;
  spam: number;
  expired: number;
  uniqueCounterparties: number;
};
