-- Season 01 is an opt-in, off-chain edition. Keep assigned numbers even
-- if a profile is later deleted. A number is never recycled.
create table if not exists genesis_members (
  number smallint primary key check (number between 1 and 100),
  profile_id text unique references profiles(id) on delete set null,
  joined_at timestamptz not null default now()
);

-- One statement per request, including through a transaction pooler.
-- Serialize the allocation only. A sequence would consume slots on retries.
create or replace function pairc_join_genesis(member_key text, expected_profile uuid)
returns integer language plpgsql volatile security invoker as $$
declare
  member_id text;
  assigned integer;
begin
  select id into member_id from profiles where owner_key = member_key
    and public_id = expected_profile and not demo
    and btrim(display_name) <> '' and btrim(offer) <> '' and btrim(seek) <> ''
    for share;
  if member_id is null then return null; end if;
  perform pg_advisory_xact_lock(7272742);
  select number into assigned from genesis_members where profile_id = member_id;
  if found then return assigned; end if;
  select coalesce(max(number), 0) + 1 into assigned from genesis_members;
  if assigned > 100 then return 0; end if;
  insert into genesis_members (number, profile_id) values (assigned, member_id);
  return assigned;
end $$;
