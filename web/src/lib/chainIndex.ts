import { sql } from "./db";
import {
  bountyStatusLabel,
  introStatusLabel,
  outcomeName,
  type DecodedChainEvent,
} from "./chainEvents";

export type OnchainIntroView = {
  introId: string;
  status: string;
  label: string;
  stake: string;
  slashHeld: string;
  txHash: string;
  commitment: string;
};

export type MemberDeposit = OnchainIntroView & { direction: "sent" | "received" };

/** Include direct transactions and repeated deposits, even without a proposal row. */
export async function depositsForWallet(wallet?: string): Promise<MemberDeposit[]> {
  if (!wallet || !/^0x[0-9a-f]{40}$/i.test(wallet)) return [];
  const rows = await sql<Omit<MemberDeposit, "label">>(
    `select intro_id as "introId", status, stake, slash_held as "slashHeld",
            last_tx_hash as "txHash", commitment,
            case when requester = $1 then 'sent' else 'received' end as direction
       from onchain_intros
      where requester = $1 or recipient = $1
      order by last_block desc, intro_id desc`,
    [wallet.toLowerCase()],
  );
  return rows.map(row => ({ ...row, label: introStatusLabel[row.status] ?? row.status }));
}

export type OnchainBountyView = {
  bountyId: string;
  status: string;
  label: string;
  amount: string;
  payout: string;
  txHash: string;
  needCommitment: string;
};

export type OnchainReputationView = {
  agentId: string;
  accepted: number;
  declined: number;
  spam: number;
  expired: number;
  uniqueCounterparties: number;
  markerFaults: number;
  txHash: string;
};

type EventRow = {
  tx_hash: string;
  log_index: number;
  contract_address: string;
  event_name: string;
  block_number: string | number;
  block_hash: string;
  payload: Record<string, string | boolean> | string;
};

function payloadOf(row: EventRow): Record<string, string | boolean> {
  if (typeof row.payload === "string") {
    try {
      return JSON.parse(row.payload) as Record<string, string | boolean>;
    } catch {
      return {};
    }
  }
  return row.payload ?? {};
}

function arg(payload: Record<string, string | boolean>, key: string): string {
  const value = payload[key];
  return typeof value === "string" ? value : "";
}

function flag(payload: Record<string, string | boolean>, key: string): boolean {
  return payload[key] === true || payload[key] === "true";
}

export async function insertEvents(events: DecodedChainEvent[]): Promise<number> {
  let inserted = 0;
  for (const event of events) {
    const rows = await sql<{ tx_hash: string }>(
      `insert into onchain_events
        (tx_hash, log_index, contract_address, event_name, block_number, block_hash, payload)
       values ($1,$2,$3,$4,$5,$6,$7::jsonb)
       on conflict (tx_hash, log_index) do nothing
       returning tx_hash`,
      [
        event.txHash,
        event.logIndex,
        event.contractAddress,
        event.eventName,
        event.blockNumber,
        event.blockHash,
        JSON.stringify(event.args),
      ],
    );
    if (rows[0]) inserted += 1;
  }
  return inserted;
}

export async function deleteEventsAfter(blockNumber: number): Promise<void> {
  await sql("delete from onchain_events where block_number > $1", [blockNumber]);
}

export async function rebuildState(): Promise<void> {
  await sql("delete from onchain_intros");
  await sql("delete from onchain_bounties");
  await sql("delete from onchain_reputation");
  await sql("delete from onchain_reputation_events");

  const rows = await sql<EventRow>(
    "select tx_hash, log_index, contract_address, event_name, block_number, block_hash, payload from onchain_events order by block_number asc, log_index asc",
  );

  for (const row of rows) {
    await applyEvent({
      contractAddress: row.contract_address,
      eventName: row.event_name,
      txHash: row.tx_hash,
      logIndex: Number(row.log_index),
      blockNumber: Number(row.block_number),
      blockHash: row.block_hash,
      args: payloadOf(row),
    });
  }
}

async function touchIntro(
  introId: string,
  patch: Record<string, string | boolean | number>,
  txHash: string,
  blockNumber: number,
): Promise<void> {
  await sql(
    `insert into onchain_intros (intro_id, last_tx_hash, last_block)
     values ($1,$2,$3)
     on conflict (intro_id) do nothing`,
    [introId, txHash, blockNumber],
  );
  const sets = ["last_tx_hash = $2", "last_block = $3", "updated_at = now()"];
  const params: unknown[] = [introId, txHash, blockNumber];
  for (const [column, value] of Object.entries(patch)) {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  await sql(`update onchain_intros set ${sets.join(", ")} where intro_id = $1`, params);
}

async function touchBounty(
  bountyId: string,
  patch: Record<string, string | boolean | number>,
  txHash: string,
  blockNumber: number,
): Promise<void> {
  await sql(
    `insert into onchain_bounties (bounty_id, last_tx_hash, last_block)
     values ($1,$2,$3)
     on conflict (bounty_id) do nothing`,
    [bountyId, txHash, blockNumber],
  );
  const sets = ["last_tx_hash = $2", "last_block = $3", "updated_at = now()"];
  const params: unknown[] = [bountyId, txHash, blockNumber];
  for (const [column, value] of Object.entries(patch)) {
    params.push(value);
    sets.push(`${column} = $${params.length}`);
  }
  await sql(`update onchain_bounties set ${sets.join(", ")} where bounty_id = $1`, params);
}

async function applyEvent(event: DecodedChainEvent): Promise<void> {
  const { eventName, args, txHash, blockNumber, logIndex } = event;
  const introId = arg(args, "introId");
  const bountyId = arg(args, "bountyId");

  switch (eventName) {
    case "IntroOpened":
      await touchIntro(
        introId,
        {
          requester: arg(args, "requester").toLowerCase(),
          recipient: arg(args, "recipient").toLowerCase(),
          requester_agent_id: arg(args, "requesterAgentId"),
          recipient_agent_id: arg(args, "recipientAgentId"),
          commitment: arg(args, "commitment").toLowerCase(),
          stake: arg(args, "stake"),
          expires_at: Number(arg(args, "expiresAt") || 0),
          status: "pending",
        },
        txHash,
        blockNumber,
      );
      break;
    case "AgentFitAccepted":
      await touchIntro(introId, { agent_accepted: true }, txHash, blockNumber);
      break;
    case "IntroAccepted":
      await touchIntro(introId, { status: "accepted", slash_held: "0" }, txHash, blockNumber);
      break;
    case "IntroDeclined":
      await touchIntro(introId, { status: "declined", slash_held: "0" }, txHash, blockNumber);
      break;
    case "RecipientOverrodeAgent":
      await touchIntro(introId, { status: "declined" }, txHash, blockNumber);
      break;
    case "IntroMarkedSpam":
      await touchIntro(
        introId,
        {
          status: "spam",
          slash_held: arg(args, "slashedAmount"),
          refunded: arg(args, "refundedAmount"),
        },
        txHash,
        blockNumber,
      );
      break;
    case "SpamMarkRateLimited":
      await touchIntro(introId, { status: "declined" }, txHash, blockNumber);
      break;
    case "SpamDisputed":
      await touchIntro(
        introId,
        { status: "spam_disputed", dispute_hash: arg(args, "requestHash").toLowerCase() },
        txHash,
        blockNumber,
      );
      break;
    case "SpamFinalized":
      await touchIntro(introId, { status: "spam", slash_held: "0" }, txHash, blockNumber);
      break;
    case "SpamDisputeResolved":
      await touchIntro(
        introId,
        { status: flag(args, "upheld") ? "spam" : "spam_overturned", slash_held: "0" },
        txHash,
        blockNumber,
      );
      break;
    case "IntroExpired":
      await touchIntro(introId, { status: "expired", slash_held: "0" }, txHash, blockNumber);
      break;
    case "BountyPosted":
      await touchBounty(
        bountyId,
        {
          poster: arg(args, "poster").toLowerCase(),
          need_commitment: arg(args, "needCommitment").toLowerCase(),
          amount: arg(args, "amount"),
          expires_at: Number(arg(args, "expiresAt") || 0),
          status: "funded",
        },
        txHash,
        blockNumber,
      );
      break;
    case "MatchSubmitted":
      await touchBounty(
        bountyId,
        {
          connector: arg(args, "connector").toLowerCase(),
          match_commitment: arg(args, "matchCommitment").toLowerCase(),
          status: "submitted",
        },
        txHash,
        blockNumber,
      );
      break;
    case "CounterpartyAccepted":
      await touchBounty(
        bountyId,
        { counterparty: arg(args, "counterparty").toLowerCase(), poster_confirmed: true },
        txHash,
        blockNumber,
      );
      break;
    case "MatchConfirmed":
      await touchBounty(bountyId, { counterparty_confirmed: true }, txHash, blockNumber);
      break;
    case "BountyCompleted":
      await touchBounty(
        bountyId,
        {
          status: "completed",
          connector: arg(args, "connector").toLowerCase(),
          payout: arg(args, "payout"),
          fee: arg(args, "fee"),
        },
        txHash,
        blockNumber,
      );
      break;
    case "BountyCancelled":
      await touchBounty(bountyId, { status: "cancelled" }, txHash, blockNumber);
      break;
    case "BountyExpired":
      await touchBounty(bountyId, { status: "expired" }, txHash, blockNumber);
      break;
    case "OutcomeRecorded": {
      const agentId = arg(args, "agentId");
      const outcome = outcomeName(args.outcome);
      if (!agentId || !outcome) break;
      await sql(
        `insert into onchain_reputation_events
          (tx_hash, log_index, agent_id, counterparty, outcome, commitment, block_number)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (tx_hash, log_index) do nothing`,
        [
          txHash,
          logIndex,
          agentId,
          arg(args, "counterparty").toLowerCase(),
          outcome,
          arg(args, "introCommitment").toLowerCase(),
          blockNumber,
        ],
      );
      await recomputeReputation(agentId, txHash, blockNumber);
      break;
    }
    case "MarkerFaultRecorded": {
      const agentId = arg(args, "agentId");
      if (!agentId) break;
      await sql(
        `insert into onchain_reputation_events
          (tx_hash, log_index, agent_id, counterparty, outcome, commitment, block_number)
         values ($1,$2,$3,$4,'marker_fault',$5,$6)
         on conflict (tx_hash, log_index) do nothing`,
        [
          txHash,
          logIndex,
          agentId,
          arg(args, "counterparty").toLowerCase(),
          arg(args, "introCommitment").toLowerCase(),
          blockNumber,
        ],
      );
      await recomputeReputation(agentId, txHash, blockNumber);
      break;
    }
    default:
      break;
  }
}

async function recomputeReputation(agentId: string, txHash: string, blockNumber: number): Promise<void> {
  const rows = await sql<{ outcome: string; counterparty: string }>(
    "select outcome, counterparty from onchain_reputation_events where agent_id = $1",
    [agentId],
  );
  const counts = { accepted: 0, declined: 0, spam: 0, expired: 0, marker_faults: 0 };
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.outcome === "marker_fault") counts.marker_faults += 1;
    else if (row.outcome === "accepted") counts.accepted += 1;
    else if (row.outcome === "declined") counts.declined += 1;
    else if (row.outcome === "spam") counts.spam += 1;
    else if (row.outcome === "expired") counts.expired += 1;
    if (row.outcome !== "marker_fault" && row.counterparty) seen.add(row.counterparty);
  }
  await sql(
    `insert into onchain_reputation
      (agent_id, accepted, declined, spam, expired, unique_counterparties, marker_faults, last_tx_hash, last_block, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
     on conflict (agent_id) do update set
       accepted = excluded.accepted,
       declined = excluded.declined,
       spam = excluded.spam,
       expired = excluded.expired,
       unique_counterparties = excluded.unique_counterparties,
       marker_faults = excluded.marker_faults,
       last_tx_hash = excluded.last_tx_hash,
       last_block = excluded.last_block,
       updated_at = now()`,
    [
      agentId,
      counts.accepted,
      counts.declined,
      counts.spam,
      counts.expired,
      seen.size,
      counts.marker_faults,
      txHash,
      blockNumber,
    ],
  );
}

export async function linkRecords(): Promise<void> {
  await sql("update onchain_intros set proposal_id = null");
  await sql("update onchain_bounties set bounty_row_id = null");

  await sql(`
    update onchain_intros oi
       set proposal_id = p.id
      from proposals p
     where oi.commitment <> ''
       and lower(p.commitment) = lower(oi.commitment)
  `);

  await sql(`
    update onchain_intros oi
       set proposal_id = p.id
      from proposals p
      join profiles a on a.id = p.profile_a
      join profiles b on b.id = p.profile_b
     where oi.proposal_id is null
       and oi.requester <> ''
       and oi.recipient <> ''
       and (
         (lower(a.wallet) = oi.requester and lower(b.wallet) = oi.recipient)
         or (lower(b.wallet) = oi.requester and lower(a.wallet) = oi.recipient)
       )
  `);

  await sql(`
    update onchain_bounties ob
       set bounty_row_id = b.id
      from bounties b
     where ob.need_commitment <> ''
       and lower(b.need_commitment) = lower(ob.need_commitment)
  `);
}

export async function ingestDecodedEvents(events: DecodedChainEvent[]): Promise<{ inserted: number }> {
  const inserted = await insertEvents(events);
  await rebuildState();
  await linkRecords();
  return { inserted };
}

export async function onchainIntroForProposal(proposalId: string, commitment: string): Promise<OnchainIntroView | null> {
  const rows = await sql<{
    intro_id: string;
    status: string;
    stake: string;
    slash_held: string;
    last_tx_hash: string;
    commitment: string;
  }>(
    `select intro_id, status, stake, slash_held, last_tx_hash, commitment
       from onchain_intros
      where proposal_id = $1 or (commitment <> '' and lower(commitment) = lower($2))
      order by last_block desc
      limit 1`,
    [proposalId, commitment],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    introId: row.intro_id,
    status: row.status,
    label: introStatusLabel[row.status] ?? row.status,
    stake: row.stake,
    slashHeld: row.slash_held,
    txHash: row.last_tx_hash,
    commitment: row.commitment,
  };
}

export async function onchainBountyForRow(bountyId: string, needCommitment: string): Promise<OnchainBountyView | null> {
  const rows = await sql<{
    bounty_id: string;
    status: string;
    amount: string;
    payout: string;
    last_tx_hash: string;
    need_commitment: string;
  }>(
    `select bounty_id, status, amount, payout, last_tx_hash, need_commitment
       from onchain_bounties
      where bounty_row_id = $1 or (need_commitment <> '' and lower(need_commitment) = lower($2))
      order by last_block desc
      limit 1`,
    [bountyId, needCommitment],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    bountyId: row.bounty_id,
    status: row.status,
    label: bountyStatusLabel[row.status] ?? row.status,
    amount: row.amount,
    payout: row.payout,
    txHash: row.last_tx_hash,
    needCommitment: row.need_commitment,
  };
}

export async function onchainReputationForAgent(agentId: string): Promise<OnchainReputationView | null> {
  if (!agentId) return null;
  const rows = await sql<{
    agent_id: string;
    accepted: number;
    declined: number;
    spam: number;
    expired: number;
    unique_counterparties: number;
    marker_faults: number;
    last_tx_hash: string;
  }>("select * from onchain_reputation where agent_id = $1", [agentId]);
  const row = rows[0];
  if (!row) return null;
  return {
    agentId: row.agent_id,
    accepted: Number(row.accepted),
    declined: Number(row.declined),
    spam: Number(row.spam),
    expired: Number(row.expired),
    uniqueCounterparties: Number(row.unique_counterparties),
    markerFaults: Number(row.marker_faults),
    txHash: row.last_tx_hash,
  };
}

export async function allowSyncTx(owner: string): Promise<boolean> {
  const rows = await sql(
    `insert into sync_tx_limits as q (owner_key, window_start, hits)
     values ($1, date_trunc('minute', now()), 1)
     on conflict (owner_key) do update set
       hits = case when q.window_start = excluded.window_start then q.hits + 1 else 1 end,
       window_start = excluded.window_start
     where q.window_start <> excluded.window_start or q.hits < 10
     returning hits`,
    [owner],
  );
  return rows.length === 1;
}
