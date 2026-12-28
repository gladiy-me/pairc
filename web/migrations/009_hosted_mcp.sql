create table if not exists agent_tokens (
  id text primary key,
  owner_key text not null,
  name text not null,
  digest text unique not null,
  allow_respond boolean not null default false,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);
create index if not exists agent_tokens_owner on agent_tokens (owner_key, created_at desc);

create table if not exists agent_token_calls (
  id text primary key,
  token_id text not null,
  owner_key text not null,
  tool text not null,
  ok boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists agent_token_calls_owner on agent_token_calls (owner_key, created_at desc);

create table if not exists agent_rate_limits (
  subject text primary key,
  window_start timestamptz not null,
  hits integer not null
);

create table if not exists oauth_clients (
  client_id text primary key,
  client_name text not null default '',
  redirect_uris text not null,
  created_at timestamptz not null default now()
);

create table if not exists oauth_codes (
  digest text primary key,
  client_id text not null,
  owner_key text not null,
  redirect_uri text not null,
  code_challenge text not null,
  resource text not null,
  allow_respond boolean not null default false,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table if not exists oauth_grants (
  id text primary key,
  client_id text not null,
  owner_key text not null,
  access_digest text unique not null,
  refresh_digest text unique not null,
  allow_respond boolean not null default false,
  access_expires_at timestamptz not null,
  refresh_expires_at timestamptz not null,
  revoked_at timestamptz
);
