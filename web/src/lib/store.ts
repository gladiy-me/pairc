import { createHash, randomUUID } from "node:crypto";
import { sql } from "./db";
import { negotiate } from "./match";
import { isErc8004AgentId } from "./agentId";
import { preservedAgentId } from "./agentIdPreserve";
import { canDisputeSpam, recordedSpamStatus, type DisputeStatus } from "./grief";
import { DEMO_BOUNTIES, DEMO_PROFILES, DEMO_REPUTATION } from "./seed";
import {
  onchainBountyForRow,
  onchainIntroForProposal,
  onchainReputationForAgent,
  type OnchainBountyView,
  type OnchainIntroView,
  type OnchainReputationView,
} from "./chainIndex";
import type { Bounty, Locale, Profile, Proposal, ProposalStatus, Reputation } from "./types";

type ProfileRow = {
  id: string;
  owner_key: string;
  display_name: string;
  role: string;
  offer: string;
  seek: string;
  contact: string;
  wallet: string;
  agent_id: string;
  locale: string;
  demo: boolean;
};

type ProposalRow = {
  id: string;
  profile_a: string;
  profile_b: string;
  score_a: number;
  score_b: number;
  rationale_a: string;
  rationale_b: string;
  provider_a: string;
  provider_b: string;
  commitment: string;
  status_a: ProposalStatus;
  status_b: ProposalStatus;
  demo: boolean;
  agent_accepted: boolean;
  overrode_agent: boolean;
  dispute_status: DisputeStatus;
};

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    ownerKey: row.owner_key,
    displayName: row.display_name,
    role: row.role,
    offer: row.offer,
    seek: row.seek,
    contact: row.contact,
    wallet: row.wallet,
    agentId: row.agent_id,
    locale: "en",
    demo: Boolean(row.demo),
  };
}

function mapProposal(row: ProposalRow): Proposal {
  return {
    id: row.id,
    profileA: row.profile_a,
    profileB: row.profile_b,
    scoreA: Number(row.score_a),
    scoreB: Number(row.score_b),
    rationaleA: row.rationale_a,
    rationaleB: row.rationale_b,
    providerA: row.provider_a || "",
    providerB: row.provider_b || "",
    commitment: row.commitment,
    statusA: row.status_a,
    statusB: row.status_b,
    demo: Boolean(row.demo),
    agentAccepted: row.agent_accepted !== false,
    overrodeAgent: Boolean(row.overrode_agent),
    disputeStatus: row.dispute_status || "",
  };
}

export function commitmentFor(parts: string[]): string {
  return "0x" + createHash("sha256").update(parts.join("|")).digest("hex");
}

let seeding: Promise<void> | null = null;

export async function ensureSeed(): Promise<void> {
  seeding ??= seedOnce().catch((error) => {
    seeding = null;
    throw error;
  });
  await seeding;
}

async function seedOnce(): Promise<void> {
  for (const p of DEMO_PROFILES) {
    await sql(
      `insert into profiles (id, owner_key, display_name, role, offer, seek, contact, wallet, agent_id, locale, demo)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true)
       on conflict (id) do update set
         display_name = excluded.display_name,
         role = excluded.role,
         offer = excluded.offer,
         seek = excluded.seek,
         contact = excluded.contact,
         wallet = excluded.wallet,
         agent_id = excluded.agent_id,
         locale = 'en',
         updated_at = now()`,
      [p.id, p.ownerKey, p.displayName, p.role, p.offer, p.seek, p.contact, p.wallet, p.agentId, "en"],
    );
  }
  for (const r of DEMO_REPUTATION) {
    await sql(
      `insert into reputation (profile_id, accepted, declined, spam, expired, unique_counterparties)
       values ($1,$2,$3,$4,$5,$6)
       on conflict (profile_id) do nothing`,
      [r.profileId, r.accepted, r.declined, r.spam, r.expired, r.uniqueCounterparties],
    );
  }

  for (const bounty of DEMO_BOUNTIES) {
    await sql(
      `insert into bounties (id, owner_key, poster_profile, brief, need_commitment, amount_usdc, status, demo)
       values ($1,$2,$3,$4,$5,$6,'open',true)
       on conflict (id) do update set
         brief = excluded.brief,
         amount_usdc = excluded.amount_usdc,
         need_commitment = excluded.need_commitment`,
      [
        bounty.id,
        bounty.ownerKey,
        bounty.posterProfile,
        bounty.brief,
        commitmentFor([...bounty.commitmentParts]),
        bounty.amountUsdc,
      ],
    );
  }

  await refreshMissingProposalScores();
}

/** Score only proposals that do not already have both rationales. */
export async function refreshMissingProposalScores(): Promise<number> {
  const proposals = await sql<ProposalRow>("select * from proposals");
  let scored = 0;
  for (const row of proposals) {
    if (row.id.startsWith("sample-spam-dispute:")) continue;
    if (row.rationale_a?.trim() && row.rationale_b?.trim()) continue;
    const profiles = await sql<ProfileRow>("select * from profiles where id = $1 or id = $2", [
      row.profile_a,
      row.profile_b,
    ]);
    const a = profiles.find((profile) => profile.id === row.profile_a);
    const b = profiles.find((profile) => profile.id === row.profile_b);
    if (!a || !b) continue;
    const result = await negotiate(mapProfile(a), mapProfile(b), undefined, await reputationPair(mapProfile(a), mapProfile(b)));
    if (!result.propose) continue;
    await sql(
      `update proposals
       set score_a = $2, score_b = $3, rationale_a = $4, rationale_b = $5, provider_a = $6, provider_b = $7
       where id = $1`,
      [
        row.id,
        result.scoreA.score,
        result.scoreB.score,
        result.scoreA.rationale,
        result.scoreB.rationale,
        result.scoreA.provider || "",
        result.scoreB.provider || "",
      ],
    );
    scored += 1;
  }
  return scored;
}

export async function getProfileByOwner(ownerKey: string): Promise<Profile | null> {
  await ensureSeed();
  const rows = await sql<ProfileRow>("select * from profiles where owner_key = $1", [ownerKey]);
  return rows[0] ? mapProfile(rows[0]) : null;
}

export async function getProfile(id: string): Promise<Profile | null> {
  await ensureSeed();
  const rows = await sql<ProfileRow>("select * from profiles where id = $1", [id]);
  return rows[0] ? mapProfile(rows[0]) : null;
}

export async function listProfiles(): Promise<Profile[]> {
  await ensureSeed();
  const rows = await sql<ProfileRow>("select * from profiles order by demo desc, display_name asc");
  return rows.map(mapProfile);
}

export async function upsertProfile(
  ownerKey: string,
  input: {
    displayName: string;
    role: string;
    offer: string;
    seek: string;
    contact: string;
    wallet: string;
    agentId?: string;
    locale: Locale;
  },
): Promise<Profile> {
  await ensureSeed();
  const id = `user:${ownerKey}`;
  const existing = await getProfileByOwner(ownerKey);
  const agentId = preservedAgentId(input.agentId, existing?.agentId);
  if (agentId && !isErc8004AgentId(agentId)) {
    throw new Error("Agent id must be an ERC-8004 decimal token id.");
  }
  const wallet = input.wallet || existing?.wallet || "";
  await sql(
    `insert into profiles (id, owner_key, display_name, role, offer, seek, contact, wallet, agent_id, locale, demo, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,now())
     on conflict (owner_key) do update set
       display_name = excluded.display_name,
       role = excluded.role,
       offer = excluded.offer,
       seek = excluded.seek,
       contact = excluded.contact,
       wallet = excluded.wallet,
       agent_id = excluded.agent_id,
       locale = excluded.locale,
       updated_at = now()`,
    [
      id,
      ownerKey,
      input.displayName.slice(0, 80),
      input.role.slice(0, 40),
      input.offer.slice(0, 800),
      input.seek.slice(0, 800),
      input.contact.slice(0, 120),
      wallet.slice(0, 80),
      agentId.slice(0, 78),
      input.locale,
    ],
  );
  await sql(
    `insert into reputation (profile_id) values ($1) on conflict (profile_id) do nothing`,
    [id],
  );
  const saved = await getProfileByOwner(ownerKey);
  if (!saved) throw new Error("profile save failed");
  return saved;
}

export async function runMatching(ownerKey: string): Promise<Proposal[]> {
  const me = await getProfileByOwner(ownerKey);
  if (!me) return [];
  const others = (await listProfiles()).filter((p) => p.id !== me.id);
  const created: Proposal[] = [];
  const pending: Profile[] = [];

  for (const other of others) {
    const existing = await sql<ProposalRow>(
      `select * from proposals
       where (profile_a = $1 and profile_b = $2) or (profile_a = $2 and profile_b = $1)`,
      [me.id, other.id],
    );
    if (!existing[0]) pending.push(other);
  }

  const { llmConcurrency } = await import("./match");
  const width = llmConcurrency();
  for (let index = 0; index < pending.length; index += width) {
    const batch = pending.slice(index, index + width);
    const results = await Promise.all(
      batch.map(async (other) => ({ other, result: await negotiate(me, other, undefined, await reputationPair(me, other)) })),
    );
    for (const { other, result } of results) {
      if (!result.propose) continue;
      const id = randomUUID();
      const commitment = commitmentFor([me.id, other.id, result.scoreA.rationale, result.scoreB.rationale]);
      await sql(
        `insert into proposals
          (id, profile_a, profile_b, score_a, score_b, rationale_a, rationale_b, provider_a, provider_b, commitment, demo)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          id,
          me.id,
          other.id,
          result.scoreA.score,
          result.scoreB.score,
          result.scoreA.rationale,
          result.scoreB.rationale,
          result.scoreA.provider || "",
          result.scoreB.provider || "",
          commitment,
          me.demo || other.demo,
        ],
      );
      const row = await sql<ProposalRow>("select * from proposals where id = $1", [id]);
      if (row[0]) created.push(mapProposal(row[0]));
    }
  }
  return created;
}

async function ensureDisputeSample(me: Profile): Promise<void> {
  if (me.demo) return;
  const otherId = me.id === "demo:sam" ? "demo:diego" : "demo:sam";
  const other = await getProfile(otherId);
  if (!other) return;
  const id = `sample-spam-dispute:${me.id}`;
  const rationale =
    "Demo example, not a real dispute. This sample intro was marked spam before the recipient agent accepted the fit, so a slash is held and you can try the dispute flow.";
  await sql(
    `insert into proposals
      (id, profile_a, profile_b, score_a, score_b, rationale_a, rationale_b, commitment, status_a, status_b, demo, agent_accepted, dispute_status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,'accepted','spam',true,false,'')
     on conflict (id) do update set
       rationale_a = excluded.rationale_a,
       rationale_b = excluded.rationale_b,
       demo = true`,
    [id, me.id, other.id, 84, 81, rationale, rationale, commitmentFor(["sample-spam-dispute", me.id, other.id])],
  );
}

async function reputationPair(a: Profile, b: Profile) {
  const [left, right] = await Promise.all([
    a.agentId ? onchainReputationForAgent(a.agentId) : Promise.resolve(null),
    b.agentId ? onchainReputationForAgent(b.agentId) : Promise.resolve(null),
  ]);
  return {
    a: left
      ? {
          accepted: left.accepted,
          declined: left.declined,
          spam: left.spam,
          expired: left.expired,
          uniqueCounterparties: left.uniqueCounterparties,
        }
      : null,
    b: right
      ? {
          accepted: right.accepted,
          declined: right.declined,
          spam: right.spam,
          expired: right.expired,
          uniqueCounterparties: right.uniqueCounterparties,
        }
      : null,
  };
}

export async function inboxFor(ownerKey: string): Promise<
  Array<
    Proposal & {
      other: Profile;
      myStatus: ProposalStatus;
      theirStatus: ProposalStatus;
      myRationale: string;
      myProvider: string;
      revealedContact: string | null;
      canDispute: boolean;
      onchain: OnchainIntroView | null;
    }
  >
> {
  const me = await getProfileByOwner(ownerKey);
  if (!me) return [];
  await ensureDisputeSample(me);
  const rows = await sql<ProposalRow>(
    "select * from proposals where profile_a = $1 or profile_b = $1 order by created_at desc",
    [me.id],
  );
  const out = [];
  for (const row of rows) {
    const proposal = mapProposal(row);
    const iAmA = proposal.profileA === me.id;
    const otherId = iAmA ? proposal.profileB : proposal.profileA;
    const other = await getProfile(otherId);
    if (!other) continue;
    const myStatus = iAmA ? proposal.statusA : proposal.statusB;
    const theirStatus = iAmA ? proposal.statusB : proposal.statusA;
    const bothYes = myStatus === "accepted" && theirStatus === "accepted";
    out.push({
      ...proposal,
      other: { ...other, contact: bothYes ? other.contact : "", offer: other.offer, seek: "" },
      myStatus,
      theirStatus,
      myRationale: iAmA ? proposal.rationaleA : proposal.rationaleB,
      myProvider: iAmA ? proposal.providerA : proposal.providerB,
      revealedContact: bothYes ? other.contact : null,
      canDispute: canDisputeSpam({
        myStatus,
        theirStatus,
        disputeStatus: proposal.disputeStatus,
      }),
      onchain: await onchainIntroForProposal(proposal.id, proposal.commitment),
    });
  }
  return out;
}

export async function respond(
  ownerKey: string,
  proposalId: string,
  decision: "accepted" | "declined" | "spam",
): Promise<void> {
  const me = await getProfileByOwner(ownerKey);
  if (!me) throw new Error("no profile");
  const rows = await sql<ProposalRow>("select * from proposals where id = $1", [proposalId]);
  const row = rows[0];
  if (!row) throw new Error("missing proposal");
  const proposal = mapProposal(row);
  if (proposal.profileA !== me.id && proposal.profileB !== me.id) throw new Error("forbidden");

  const iAmA = proposal.profileA === me.id;
  const current = iAmA ? proposal.statusA : proposal.statusB;
  if (current !== "pending") throw new Error("already decided");

  // Inbox intros are shown only after the recipient agent accepted the fit.
  // A later spam mark is an override: record a decline, refund the sender, and
  // do not write a spam outcome.
  const recorded = decision === "spam" ? recordedSpamStatus(proposal.agentAccepted) : decision;
  const overrode = decision === "spam" && recorded === "declined";

  // The pending check, demo response and reputation update commit together.
  const side = iAmA ? "status_a" : "status_b";
  const opposite = iAmA ? "status_b" : "status_a";
  const otherId = iAmA ? proposal.profileB : proposal.profileA;
  const column = recorded === "accepted" ? "accepted" : recorded === "spam" ? "spam" : "declined";
  const changed = await sql(
    `with decision as (
       update proposals set ${side} = $2, overrode_agent = $3,
         ${opposite} = case when $2 = 'accepted' and exists
          (select 1 from profiles where id=$4 and demo) then 'accepted' else ${opposite} end
       where id=$1 and ${side}='pending' returning id, demo
     ), pair as (
       insert into reputation_pairs (profile_id, other_id)
       select $4, $5 from decision where not demo
       on conflict do nothing returning profile_id
     ), counted as (
       insert into reputation (profile_id, ${column}, unique_counterparties)
       select $4, 1, (select count(*) from pair)::int from decision where not demo
       on conflict (profile_id) do update set
         ${column} = reputation.${column} + 1,
         unique_counterparties = reputation.unique_counterparties + excluded.unique_counterparties
     ) select id from decision`,
    [proposalId, recorded, overrode, otherId, me.id],
  );
  if (!changed.length) throw new Error("already decided");
}

export async function disputeSpam(ownerKey: string, proposalId: string): Promise<void> {
  const me = await getProfileByOwner(ownerKey);
  if (!me) throw new Error("no profile");
  const rows = await sql<ProposalRow>("select * from proposals where id = $1", [proposalId]);
  const row = rows[0];
  if (!row) throw new Error("missing proposal");
  const proposal = mapProposal(row);
  if (proposal.profileA !== me.id && proposal.profileB !== me.id) throw new Error("forbidden");

  const iAmA = proposal.profileA === me.id;
  const myStatus = iAmA ? proposal.statusA : proposal.statusB;
  const theirStatus = iAmA ? proposal.statusB : proposal.statusA;
  if (!canDisputeSpam({ myStatus, theirStatus, disputeStatus: proposal.disputeStatus })) {
    throw new Error("this intro cannot be disputed");
  }
  await sql("update proposals set dispute_status = 'open' where id = $1", [proposalId]);
}

export async function listBounties(): Promise<Array<Bounty & { onchain: OnchainBountyView | null }>> {
  await ensureSeed();
  const rows = await sql<{
    id: string;
    owner_key: string;
    poster_profile: string;
    brief: string;
    need_commitment: string;
    amount_usdc: string;
    status: string;
    connector_name: string;
    match_summary: string;
    demo: boolean;
  }>("select * from bounties order by created_at desc");
  const out = [];
  for (const r of rows) {
    out.push({
      id: r.id,
      ownerKey: r.owner_key,
      posterProfile: r.poster_profile,
      brief: r.brief,
      needCommitment: r.need_commitment,
      amountUsdc: r.amount_usdc,
      status: r.status,
      connectorName: r.connector_name,
      matchSummary: r.match_summary,
      demo: Boolean(r.demo),
      onchain: r.demo ? null : await onchainBountyForRow(r.id, r.need_commitment),
    });
  }
  return out;
}

export async function postBounty(ownerKey: string, brief: string, amountUsdc: string): Promise<Bounty> {
  const me = await getProfileByOwner(ownerKey);
  if (!me) throw new Error("no profile");
  const id = randomUUID();
  const needCommitment = commitmentFor(["bounty", me.id, brief, amountUsdc]);
  await sql(
    `insert into bounties (id, owner_key, poster_profile, brief, need_commitment, amount_usdc, status, demo)
     values ($1,$2,$3,$4,$5,$6,'open',false)`,
    [id, ownerKey, me.id, brief.slice(0, 800), needCommitment, amountUsdc.slice(0, 20)],
  );
  const all = await listBounties();
  const created = all.find((b) => b.id === id);
  if (!created) throw new Error("bounty save failed");
  return created;
}

export async function referBounty(ownerKey: string, bountyId: string, note: string): Promise<void> {
  await ensureSeed();
  const bounty = (await listBounties()).find((item) => item.id === bountyId);
  if (!bounty) throw new Error("missing bounty");
  const clean = note.trim().slice(0, 400);
  if (clean.length < 8) throw new Error("Describe the match in a sentence.");
  await sql(
    `insert into bounty_referrals (id, bounty_id, owner_key, note) values ($1,$2,$3,$4)`,
    [randomUUID(), bountyId, ownerKey, clean],
  );
}

export async function listReputation(): Promise<
  Array<Reputation & { profile: Profile; onchain: OnchainReputationView | null }>
> {
  await ensureSeed();
  const profiles = await listProfiles();
  const rows = await sql<{
    profile_id: string;
    accepted: number;
    declined: number;
    spam: number;
    expired: number;
    unique_counterparties: number;
  }>("select * from reputation");
  const byId = new Map(rows.map((r) => [r.profile_id, r]));
  const out = [];
  for (const profile of profiles) {
    const r = byId.get(profile.id);
    const onchain = profile.demo ? null : await onchainReputationForAgent(profile.agentId);
    const accepted = onchain ? onchain.accepted : Number(r?.accepted ?? 0);
    const declined = onchain ? onchain.declined : Number(r?.declined ?? 0);
    const spam = onchain ? onchain.spam : Number(r?.spam ?? 0);
    const expired = onchain ? onchain.expired : Number(r?.expired ?? 0);
    const uniqueCounterparties = onchain ? onchain.uniqueCounterparties : Number(r?.unique_counterparties ?? 0);
    const outcomes = accepted + declined + spam + expired;
    if (!profile.demo && !profile.agentId && outcomes === 0) continue;
    out.push({
      profile,
      profileId: profile.id,
      accepted,
      declined,
      spam,
      expired,
      uniqueCounterparties,
      onchain,
    });
  }
  return out;
}
