-- Idempotent removal of production QA profiles and every row that depends on them.
-- Matches only display names 'Test Builder', 'Test Marketer', or names starting with 'QA Throwaway'.
-- Sessions are signed cookies and are not stored as rows.

do $$
declare
  ids text[];
  owners text[];
  n integer;
begin
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(owner_key), '{}')
    into ids, owners
  from profiles
  where display_name in ('Test Builder', 'Test Marketer')
     or starts_with(display_name, 'QA Throwaway');

  raise notice 'qa cleanup matched_profiles=%', coalesce(cardinality(ids), 0);

  delete from agent_token_calls
  where owner_key = any(owners)
     or token_id in (select id from agent_tokens where owner_key = any(owners))
     or token_id in (select id from oauth_grants where owner_key = any(owners));
  get diagnostics n = row_count;
  raise notice 'qa cleanup agent_token_calls=%', n;

  delete from agent_rate_limits
  where subject in (select id from agent_tokens where owner_key = any(owners))
     or subject in (select id from oauth_grants where owner_key = any(owners));
  get diagnostics n = row_count;
  raise notice 'qa cleanup agent_rate_limits=%', n;

  delete from agent_tokens where owner_key = any(owners);
  get diagnostics n = row_count;
  raise notice 'qa cleanup agent_tokens=%', n;

  delete from agent_access where owner_key = any(owners);
  get diagnostics n = row_count;
  raise notice 'qa cleanup agent_access=%', n;

  delete from oauth_codes where owner_key = any(owners);
  get diagnostics n = row_count;
  raise notice 'qa cleanup oauth_codes=%', n;

  delete from oauth_grants where owner_key = any(owners);
  get diagnostics n = row_count;
  raise notice 'qa cleanup oauth_grants=%', n;

  delete from matching_limits where owner_key = any(owners);
  get diagnostics n = row_count;
  raise notice 'qa cleanup matching_limits=%', n;

  delete from sync_tx_limits where owner_key = any(owners);
  get diagnostics n = row_count;
  raise notice 'qa cleanup sync_tx_limits=%', n;

  delete from bounty_referrals
  where owner_key = any(owners)
     or bounty_id in (
       select id from bounties
       where poster_profile = any(ids) or owner_key = any(owners)
     );
  get diagnostics n = row_count;
  raise notice 'qa cleanup bounty_referrals=%', n;

  delete from bounties
  where poster_profile = any(ids) or owner_key = any(owners);
  get diagnostics n = row_count;
  raise notice 'qa cleanup bounties=%', n;

  delete from reputation_pairs
  where profile_id = any(ids) or other_id = any(ids);
  get diagnostics n = row_count;
  raise notice 'qa cleanup reputation_pairs=%', n;

  delete from reputation where profile_id = any(ids);
  get diagnostics n = row_count;
  raise notice 'qa cleanup reputation=%', n;

  delete from proposals
  where profile_a = any(ids) or profile_b = any(ids);
  get diagnostics n = row_count;
  raise notice 'qa cleanup proposals=%', n;

  delete from profiles where id = any(ids);
  get diagnostics n = row_count;
  raise notice 'qa cleanup profiles=%', n;

  raise notice 'qa cleanup sessions=0';
end $$;
