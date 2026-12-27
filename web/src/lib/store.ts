import { createHash, randomUUID } from "node:crypto";
import { sql } from "./db";
import { negotiate } from "./match";
import { DEMO_BOUNTY_BRIEF, DEMO_PROFILES, DEMO_REPUTATION } from "./seed";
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
  commitment: string;
  status_a: ProposalStatus;
  status_b: ProposalStatus;
  demo: boolean;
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
    commitment: row.commitment,
    statusA: row.status_a,
    statusB: row.status_b,
    demo: Boolean(row.demo),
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

  await sql(
    `insert into bounties (id, owner_key, poster_profile, brief, need_commitment, amount_usdc, status, demo)
     values ($1,$2,$3,$4,$5,$6,'open',true)
     on conflict (id) do update set brief = excluded.brief`,
    [
      "demo:bounty-audit",
      "demo:noah",
      "demo:noah",
      DEMO_BOUNTY_BRIEF,
      commitmentFor(["bounty", "noah", "auditor"]),
      "250",
    ],
  );

  // Older local proposals may still carry the previous English rationale wording.
  const stale = await sql<ProposalRow & { name_a: string; name_b: string }>(
    `select p.*, a.display_name as name_a, b.display_name as name_b
     from proposals p
     join profiles a on a.id = p.profile_a
     join profiles b on b.id = p.profile_b
     where p.rationale_a like 'Your agent sees%' or p.rationale_a like 'Weak overlap%'
        or p.rationale_b like 'Your agent sees%' or p.rationale_b like 'Weak overlap%'`,
  );
  for (const row of stale) {
    const fitA = row.rationale_a.startsWith("Your agent sees a fit") || row.rationale_a.startsWith("Fit with");
    const fitB = row.rationale_b.startsWith("Your agent sees a fit") || row.rationale_b.startsWith("Fit with");
    await sql(
      `update proposals set rationale_a = $2, rationale_b = $3 where id = $1`,
      [
        row.id,
        fitA
          ? `Fit with ${row.name_b}: what they offer lines up with who you need.`
          : `Not enough overlap with ${row.name_b} to propose an intro.`,
        fitB
          ? `Fit with ${row.name_a}: what they offer lines up with who you need.`
          : `Not enough overlap with ${row.name_a} to propose an intro.`,
      ],
    );
  }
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
    agentId: string;
    locale: Locale;
  },
): Promise<Profile> {
  await ensureSeed();
  const id = `user:${ownerKey}`;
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
      input.wallet.slice(0, 80),
      input.agentId.slice(0, 40),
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

  for (const other of others) {
    const existing = await sql<ProposalRow>(
      `select * from proposals
       where (profile_a = $1 and profile_b = $2) or (profile_a = $2 and profile_b = $1)`,
      [me.id, other.id],
    );
    if (existing[0]) continue;

    const result = await negotiate(me, other);
    if (!result.propose) continue;

    const id = randomUUID();
    const commitment = commitmentFor([me.id, other.id, result.scoreA.rationale, result.scoreB.rationale]);
    await sql(
      `insert into proposals
        (id, profile_a, profile_b, score_a, score_b, rationale_a, rationale_b, commitment, demo)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        id,
        me.id,
        other.id,
        result.scoreA.score,
        result.scoreB.score,
        result.scoreA.rationale,
        result.scoreB.rationale,
        commitment,
        me.demo || other.demo,
      ],
    );
    const row = await sql<ProposalRow>("select * from proposals where id = $1", [id]);
    if (row[0]) created.push(mapProposal(row[0]));
  }
  return created;
}

export async function inboxFor(ownerKey: string): Promise<
  Array<
    Proposal & {
      other: Profile;
      myStatus: ProposalStatus;
      theirStatus: ProposalStatus;
      myRationale: string;
      revealedContact: string | null;
    }
  >
> {
  const me = await getProfileByOwner(ownerKey);
  if (!me) return [];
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
      revealedContact: bothYes ? other.contact : null,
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

  if (iAmA) {
    await sql("update proposals set status_a = $2 where id = $1", [proposalId, decision]);
  } else {
    await sql("update proposals set status_b = $2 where id = $1", [proposalId, decision]);
  }

  // Demo personas are sample data. When the human accepts, the demo side accepts too
  // so the double opt-in reveal can be shown. A decline or spam mark stays one-sided.
  const other = await getProfile(iAmA ? proposal.profileB : proposal.profileA);
  if (decision === "accepted" && other?.demo) {
    if (iAmA) await sql("update proposals set status_b = 'accepted' where id = $1", [proposalId]);
    else await sql("update proposals set status_a = 'accepted' where id = $1", [proposalId]);
  }

  const otherId = iAmA ? proposal.profileB : proposal.profileA;
  const column = decision === "accepted" ? "accepted" : decision === "spam" ? "spam" : "declined";
  await sql(
    `insert into reputation (profile_id, ${column}, unique_counterparties)
     values ($1, 1, 1)
     on conflict (profile_id) do update set
       ${column} = reputation.${column} + 1,
       unique_counterparties = reputation.unique_counterparties + 1`,
    [otherId],
  );
}

export async function listBounties(): Promise<Bounty[]> {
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
  return rows.map((r) => ({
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
  }));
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

export async function listReputation(): Promise<Array<Reputation & { profile: Profile }>> {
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
  return profiles.map((profile) => {
    const r = byId.get(profile.id);
    return {
      profile,
      profileId: profile.id,
      accepted: Number(r?.accepted ?? 0),
      declined: Number(r?.declined ?? 0),
      spam: Number(r?.spam ?? 0),
      expired: Number(r?.expired ?? 0),
      uniqueCounterparties: Number(r?.unique_counterparties ?? 0),
    };
  });
}
