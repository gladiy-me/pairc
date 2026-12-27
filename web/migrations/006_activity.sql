create table if not exists reputation_pairs (
  profile_id text not null references profiles(id),
  other_id text not null references profiles(id),
  primary key (profile_id,other_id)
);
insert into reputation_pairs (profile_id,other_id)
select profile_b,profile_a from proposals where not demo and status_a <> 'pending'
union select profile_a,profile_b from proposals where not demo and status_b <> 'pending'
on conflict do nothing;

create table if not exists matching_limits (
  owner_key text primary key,
  window_start timestamptz not null,
  hits integer not null
);
