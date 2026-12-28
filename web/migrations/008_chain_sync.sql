-- Chain -> DB indexer tables. Additive and idempotent.

create table if not exists chain_cursors (
  contract_address text primary key,
  last_block bigint not null,
  last_block_hash text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists onchain_events (
  tx_hash text not null,
  log_index integer not null,
  contract_address text not null,
  event_name text not null,
  block_number bigint not null,
  block_hash text not null default '',
  payload jsonb not null default '{}'::jsonb,
  ingested_at timestamptz not null default now(),
  primary key (tx_hash, log_index)
);

create index if not exists onchain_events_block_idx on onchain_events (block_number, log_index);
create index if not exists onchain_events_contract_idx on onchain_events (contract_address, block_number);

create table if not exists onchain_intros (
  intro_id text primary key,
  requester text not null default '',
  recipient text not null default '',
  requester_agent_id text not null default '',
  recipient_agent_id text not null default '',
  commitment text not null default '',
  stake text not null default '0',
  expires_at bigint not null default 0,
  status text not null default 'pending',
  agent_accepted boolean not null default false,
  slash_held text not null default '0',
  refunded text not null default '0',
  dispute_hash text not null default '',
  last_tx_hash text not null default '',
  last_block bigint not null default 0,
  proposal_id text,
  updated_at timestamptz not null default now()
);

create index if not exists onchain_intros_commitment_idx on onchain_intros (lower(commitment));
create index if not exists onchain_intros_proposal_idx on onchain_intros (proposal_id);
create index if not exists onchain_intros_wallets_idx on onchain_intros (lower(requester), lower(recipient));

create table if not exists onchain_bounties (
  bounty_id text primary key,
  poster text not null default '',
  connector text not null default '',
  counterparty text not null default '',
  need_commitment text not null default '',
  match_commitment text not null default '',
  amount text not null default '0',
  payout text not null default '0',
  fee text not null default '0',
  expires_at bigint not null default 0,
  status text not null default 'funded',
  poster_confirmed boolean not null default false,
  counterparty_confirmed boolean not null default false,
  last_tx_hash text not null default '',
  last_block bigint not null default 0,
  bounty_row_id text,
  updated_at timestamptz not null default now()
);

create index if not exists onchain_bounties_commitment_idx on onchain_bounties (lower(need_commitment));
create index if not exists onchain_bounties_row_idx on onchain_bounties (bounty_row_id);

create table if not exists onchain_reputation (
  agent_id text primary key,
  accepted integer not null default 0,
  declined integer not null default 0,
  spam integer not null default 0,
  expired integer not null default 0,
  unique_counterparties integer not null default 0,
  marker_faults integer not null default 0,
  last_tx_hash text not null default '',
  last_block bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists onchain_reputation_events (
  tx_hash text not null,
  log_index integer not null,
  agent_id text not null,
  counterparty text not null default '',
  outcome text not null,
  commitment text not null default '',
  block_number bigint not null default 0,
  primary key (tx_hash, log_index)
);

create index if not exists onchain_reputation_events_agent_idx on onchain_reputation_events (agent_id);

create table if not exists sync_tx_limits (
  owner_key text primary key,
  window_start timestamptz not null,
  hits integer not null
);
