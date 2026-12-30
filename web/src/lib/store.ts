import { createHash, randomUUID } from "node:crypto";
import { sql } from "./db";
import { openContact, sealContact } from "./contact";
import { privateText } from "./privateText";
import { generate, profilePreview } from "./portrait";
import { securityEvent } from "./security";
import { negotiate, MockMatchProvider } from "./match";
import { topics, type Conditions } from "./fit";
import { isErc8004AgentId } from "./agentId";
import { preservedAgentId } from "./agentIdPreserve";
import { canDisputeSpam, recordedSpamStatus, type DisputeStatus } from "./grief";
import { DEMO_BOUNTIES, DEMO_PROFILES, DEMO_REPUTATION } from "./seed";
import {
  onchainBountyForRow,
  onchainIntroForProposal,
  onchainReputationForAgent,
  type OnchainBountyView,
  type OnchainReputationView,
} from "./chainIndex";
import type { Bounty, Locale, Profile, Proposal, ProposalStatus, Reputation } from "./types";

type ProfileRow = {
  public_id: string;
  registration_tx: import("viem").Hash | null;
  sealed_contact: string;
  external_ai: boolean;
  contact_rev: number;
  conditions: Conditions;
  match_rev: number;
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
  share_a: number | null;
  share_b: number | null;
  interested_a: boolean;
  interested_b: boolean;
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
    contact: "",
    publicId: row.public_id,
    externalAI: row.external_ai,
    contactRev: row.contact_rev,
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
  const proposals = await sql<ProposalRow>(
    "select * from proposals where retired_at is null and (btrim(rationale_a)='' or btrim(rationale_b)='')",
  );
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
    const result = await negotiate(
      mapProfile(a),
      mapProfile(b),
      new MockMatchProvider(),
      await reputationPair(mapProfile(a), mapProfile(b)),
    );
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

export function ownerView(p: Profile) {
  const { displayName, role, offer, seek, contact, wallet, agentId, locale, demo, conditions, externalAI } = p;
  return {
    id: p.publicId,
    displayName,
    role,
    offer,
    seek,
    contact,
    wallet,
    agentId,
    locale,
    demo,
    conditions,
    externalAI,
  };
}

export async function getProfileByOwner(ownerKey: string, includeContact = false): Promise<Profile | null> {
  await ensureSeed();
  const rows = await sql<ProfileRow>("select * from profiles where owner_key = $1", [ownerKey]);
  return rows[0]
    ? {
        ...mapProfile(rows[0]),
        contact: !includeContact
          ? ""
          : rows[0].sealed_contact
            ? openContact(ownerKey, rows[0].sealed_contact)
            : rows[0].contact,
        conditions: rows[0].conditions,
        matchRev: rows[0].match_rev,
      }
    : null;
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
    conditions?: Conditions;
    externalAI?: boolean;
    locale: Locale;
  },
): Promise<Profile> {
  await ensureSeed();
  const id = randomUUID();
  const existing = await getProfileByOwner(ownerKey, true);
  const agentId = preservedAgentId(input.agentId, existing?.agentId);
  if (agentId && !isErc8004AgentId(agentId)) {
    throw new Error("Agent id must be an ERC-8004 decimal token id.");
  }
  const contact = input.contact.slice(0, 120);
  const sealed = sealContact(ownerKey, contact);
  const wallet = input.wallet || existing?.wallet || "";
  const changed = await sql(
    `insert into profiles (id, owner_key, display_name, role, offer, seek, contact, wallet, agent_id, locale, demo, updated_at, conditions, offer_topics, seek_topics, sealed_contact,external_ai)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,now(),coalesce($11::jsonb,'{}'::jsonb),$12,$13,$14,coalesce($15::boolean,false))
     on conflict (owner_key) do update set
       display_name = excluded.display_name,
       role = excluded.role,
       offer = excluded.offer,
       seek = excluded.seek,
       contact = '',
       sealed_contact=excluded.sealed_contact,
       contact_rev=profiles.contact_rev+case when $16::boolean then 1 else 0 end,
       external_ai=coalesce($15::boolean,profiles.external_ai),
       wallet = excluded.wallet,
       agent_id = case when profiles.registration_tx is null then excluded.agent_id else profiles.agent_id end,
       conditions = coalesce($11::jsonb, profiles.conditions),
       offer_topics = excluded.offer_topics,
       seek_topics = excluded.seek_topics,
       locale = excluded.locale,
       updated_at = now() where profiles.contact_rev=$17 returning id`,
    [
      id,
      ownerKey,
      input.displayName.slice(0, 80),
      input.role.slice(0, 40),
      input.offer.slice(0, 800),
      input.seek.slice(0, 800),
      "",
      wallet.slice(0, 80),
      agentId.slice(0, 78),
      input.locale,
      input.conditions ? JSON.stringify(input.conditions) : null,
      topics(input.offer.slice(0, 800)),
      topics(input.seek.slice(0, 800)),
      sealed,
      input.externalAI ?? null,
      existing?.contact !== contact ||
        existing?.wallet !== wallet ||
        existing?.agentId !== agentId ||
        existing?.displayName !== input.displayName,
      existing?.contactRev ?? 0,
    ],
  );
  if (!changed.length) throw Error("Refresh your profile before saving.");
  if (existing && existing.contact !== contact) await securityEvent(ownerKey, "contact_changed");
  if (existing && input.externalAI !== undefined && existing.externalAI !== input.externalAI)
    await securityEvent(ownerKey, "permissions_changed");
  await sql(`insert into reputation (profile_id) values ($1) on conflict (profile_id) do nothing`, [
    existing?.id ?? id,
  ]);
  const saved = await getProfileByOwner(ownerKey, true);
  if (!saved) throw new Error("profile save failed");
  return saved;
}

export async function reputationPair(a: Profile, b: Profile) {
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

export async function inboxFor(ownerKey: string, includeContact = true) {
  const me = await getProfileByOwner(ownerKey);
  if (!me) return [];
  const rows = await sql<ProposalRow>(
    "select * from proposals where (profile_a = $1 or profile_b = $1) and not demo and retired_at is null order by created_at desc",
    [me.id],
  );
  const out = [];
  for (const row of rows) {
    const proposal = mapProposal(row);
    const iAmA = proposal.profileA === me.id;
    const otherId = iAmA ? proposal.profileB : proposal.profileA;
    const [peer] = await sql<ProfileRow>("select * from profiles where id=$1", [otherId]);
    if (!peer) continue;
    const other = mapProfile(peer);
    const myStatus = iAmA ? proposal.statusA : proposal.statusB;
    const theirStatus = iAmA ? proposal.statusB : proposal.statusA;
    const bothYes = myStatus === "accepted" && theirStatus === "accepted";
    const shared =
      bothYes &&
      (iAmA ? row.share_a : row.share_b) === me.contactRev &&
      (iAmA ? row.share_b : row.share_a) === other.contactRev;
    const alias = "intro-" + proposal.id;
    const peerId = shared ? peer.public_id : alias;
    const clean = (s: string) => privateText(s, peer.display_name);
    out.push({
      id: proposal.id,
      demo: false,
      disputeStatus: proposal.disputeStatus,
      profileA: iAmA ? me.publicId : peerId,
      profileB: iAmA ? peerId : me.publicId,
      commitment: shared ? proposal.commitment : "",
      myScore: iAmA ? proposal.scoreA : proposal.scoreB,
      agentInterested: iAmA ? row.interested_a : row.interested_b,
      needsConsent: myStatus === "accepted" && (iAmA ? row.share_a : row.share_b) !== me.contactRev,
      shared,
      other: {
        id: peerId,
        displayName: shared ? peer.display_name : "Private member",
        role: clean(peer.role),
        offer: clean(peer.offer),
        wallet: shared ? peer.wallet : "",
        agentId: shared ? peer.agent_id : "",
        demo: false,
        // A registered portrait is linkable to a public wallet. Reveal it only after mutual consent.
        portrait: shared && peer.registration_tx
          ? generate({ tx: peer.registration_tx, id: peer.agent_id, demo: false }).seed
          : profilePreview(peer.public_id, peer.agent_id).seed,
      },
      myStatus,
      theirStatus,
      myRationale: clean(iAmA ? proposal.rationaleA : proposal.rationaleB),
      myProvider: iAmA ? proposal.providerA : proposal.providerB,
      revealedContact:
        includeContact && shared && peer.sealed_contact ? openContact(peer.owner_key, peer.sealed_contact) : null,
      canDispute: canDisputeSpam({
        myStatus,
        theirStatus,
        disputeStatus: proposal.disputeStatus,
      }),
      onchain: shared ? await onchainIntroForProposal(proposal.id, proposal.commitment) : null,
    });
  }
  return out;
}

export async function approveContact(ownerKey: string, id: string) {
  const rows = await sql(
    `update proposals q set share_a=case when q.profile_a=p.id then p.contact_rev else q.share_a end,
 share_b=case when q.profile_b=p.id then p.contact_rev else q.share_b end
 from profiles p where p.owner_key=$1 and q.id=$2 and q.retired_at is null and not q.demo
 and ((p.id=q.profile_a and q.status_a='accepted') or (p.id=q.profile_b and q.status_b='accepted')) returning q.id`,
    [ownerKey, id],
  );
  if (!rows.length) throw Error("No matching consent.");
  await securityEvent(ownerKey, "contact_shared");
}
export async function recordInterest(ownerKey: string, id: string) {
  const rows = await sql(
    `update proposals q set interested_a=q.interested_a or p.id=q.profile_a,
 interested_b=q.interested_b or p.id=q.profile_b from profiles p where p.owner_key=$1 and q.id=$2
 and not q.demo and q.retired_at is null and ((p.id=q.profile_a and q.status_a='pending') or (p.id=q.profile_b and q.status_b='pending')) returning q.id`,
    [ownerKey, id],
  );
  if (!rows.length) throw Error("No pending introduction.");
}
export async function respond(
  ownerKey: string,
  proposalId: string,
  decision: "accepted" | "declined" | "spam",
): Promise<void> {
  const me = await getProfileByOwner(ownerKey);
  if (!me) throw new Error("no profile");
  const rows = await sql<ProposalRow>("select * from proposals where id = $1 and retired_at is null and not demo", [
    proposalId,
  ]);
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
         ${iAmA ? "share_a" : "share_b"}=case when $2='accepted' then $6::integer else null end,
         ${opposite} = case when $2 = 'accepted' and exists
          (select 1 from profiles where id=$4 and demo) then 'accepted' else ${opposite} end
       where id=$1 and ${side}='pending' and retired_at is null returning id, demo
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
    [proposalId, recorded, overrode, otherId, me.id, me.contactRev],
  );
  if (!changed.length) throw new Error("already decided");
  if (recorded === "accepted") await securityEvent(ownerKey, "contact_shared");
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
    poster_profile_public: string;
    brief: string;
    need_commitment: string;
    amount_usdc: string;
    status: string;
    connector_name: string;
    match_summary: string;
    demo: boolean;
  }>(
    "select b.*,p.public_id as poster_profile_public from bounties b left join profiles p on p.id=b.poster_profile order by b.created_at desc",
  );
  const out = [];
  for (const r of rows) {
    out.push({
      id: r.id,
      ownerKey: r.owner_key,
      posterProfile: r.poster_profile_public,
      brief: privateText(r.brief),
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

export async function postBounty(ownerKey: string, brief: string, amountUsdc: string) {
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
  await sql(`insert into bounty_referrals (id, bounty_id, owner_key, note) values ($1,$2,$3,$4)`, [
    randomUUID(),
    bountyId,
    ownerKey,
    clean,
  ]);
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
