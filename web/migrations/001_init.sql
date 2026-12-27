create table if not exists profiles (
  id text primary key,
  owner_key text not null,
  display_name text not null,
  role text not null,
  offer text not null,
  seek text not null,
  contact text not null default '',
  wallet text not null default '',
  agent_id text not null default '',
  locale text not null default 'ru',
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_owner_key_uidx on profiles (owner_key);

create table if not exists proposals (
  id text primary key,
  profile_a text not null references profiles (id),
  profile_b text not null references profiles (id),
  score_a integer not null,
  score_b integer not null,
  rationale_a text not null,
  rationale_b text not null,
  commitment text not null,
  status_a text not null default 'pending',
  status_b text not null default 'pending',
  demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists bounties (
  id text primary key,
  owner_key text not null,
  poster_profile text not null references profiles (id),
  brief text not null,
  need_commitment text not null,
  amount_usdc text not null,
  status text not null default 'open',
  connector_name text not null default '',
  match_summary text not null default '',
  demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists reputation (
  profile_id text primary key references profiles (id),
  accepted integer not null default 0,
  declined integer not null default 0,
  spam integer not null default 0,
  expired integer not null default 0,
  unique_counterparties integer not null default 0
);
