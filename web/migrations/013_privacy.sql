-- Public handles are independent of login identifiers. Never rewrite escrow references.
alter table profiles add column if not exists public_id uuid not null default gen_random_uuid();
create unique index if not exists profile_public_id on profiles(public_id);
alter table profiles add column if not exists sealed_contact text not null default '';
alter table profiles add column if not exists contact_rev integer not null default 1;
alter table profiles add column if not exists external_ai boolean not null default false;
alter table proposals add column if not exists share_a integer;
alter table proposals add column if not exists share_b integer;
alter table proposals add column if not exists interested_a boolean not null default false;
alter table proposals add column if not exists interested_b boolean not null default false;

create or replace function pairc_ai_preference() returns trigger language plpgsql as $$
begin
  new.match_rev:=greatest(new.match_rev,old.match_rev+1);
  new.search_due:=now();
  if not new.external_ai and to_regclass('match_vectors') is not null then
    delete from match_vectors where profile_id=old.id;
  end if;
  return new;
end $$;
drop trigger if exists pairc_external_ai on profiles;
create trigger pairc_external_ai before update of external_ai on profiles
for each row when (new.external_ai is distinct from old.external_ai) execute function pairc_ai_preference();

create table if not exists wallet_sessions (
 digest text primary key, address text not null, created_at timestamptz not null default now(), expires_at timestamptz not null
);
create index if not exists wallet_sessions_address on wallet_sessions(address);
create index if not exists wallet_sessions_expiry on wallet_sessions(expires_at);
create table if not exists security_events (
 id uuid primary key default gen_random_uuid(), owner_key text not null, kind text not null,
 created_at timestamptz not null default now()
);
create index if not exists security_by_owner on security_events(owner_key,created_at desc);
create table if not exists request_windows (
 subject text not null, bucket text not null, window_start timestamptz not null, hits integer not null,
 primary key(subject,bucket)
);
