create table if not exists agent_access (
  owner_key text primary key,
  digest text unique not null,
  expires_at timestamptz not null
);
