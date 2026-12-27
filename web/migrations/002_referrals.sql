create table if not exists bounty_referrals (
  id text primary key,
  bounty_id text not null references bounties (id),
  owner_key text not null,
  note text not null,
  created_at timestamptz not null default now()
);

alter table profiles add column if not exists circle_wallet_id text not null default '';
