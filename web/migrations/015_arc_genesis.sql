-- Registration proofs are written only after server-side Arc verification.
alter table profiles add column registration_tx text unique
  check (registration_tx is null or (registration_tx ~ '^0x[0-9a-f]{64}$' and agent_id ~ '^(0|[1-9][0-9]{0,77})$'));
create unique index profiles_verified_agent on profiles(agent_id) where registration_tx is not null;
-- Keep an issued number and its proof reserved even after profile deletion.
-- Pre-migration members keep their numbers without asserting an Arc registration.
alter table genesis_members add column registration_tx text unique,
  add column agent_id text unique;

-- An older deployment must never issue an unverified number during promotion.
create or replace function pairc_join_genesis(member_key text, expected_profile uuid)
returns integer language sql security invoker as $$ select null::integer $$;

create function pairc_join_genesis(member_key text, expected_profile uuid, proof text, token_id text)
returns integer language plpgsql volatile security invoker as $$
declare
  member_id text;
  assigned integer;
begin
  select id into member_id from profiles where owner_key = member_key
    and owner_key ~ '^wallet:0x[0-9a-f]{40}$'
    and public_id = expected_profile and not demo
    and registration_tx = proof and agent_id = token_id
    and btrim(display_name) <> '' and btrim(offer) <> '' and btrim(seek) <> ''
    for share;
  if member_id is null then return null; end if;
  perform pg_advisory_xact_lock(7272742);
  select number into assigned from genesis_members where profile_id = member_id;
  if found then return assigned; end if;
  if exists(select from genesis_members where registration_tx = proof or agent_id = token_id)
    then return null; end if;
  select coalesce(max(number), 0) + 1 into assigned from genesis_members;
  if assigned > 100 then return 0; end if;
  insert into genesis_members (number, profile_id, registration_tx, agent_id)
    values (assigned, member_id, proof, token_id);
  return assigned;
end $$;
