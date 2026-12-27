create table if not exists siwe_nonces (
  nonce text primary key,
  expires_at timestamptz not null,
  used boolean not null default false
);

create table if not exists app_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
