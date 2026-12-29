-- New introductions are created only after the owner reviews a suggestion.
-- Keep earlier commitments and decisions intact, including pre-existing duplicates.
alter table profiles add column if not exists conditions jsonb not null default '{}';
alter table profiles add column if not exists match_rev integer not null default 1;
alter table profiles add column if not exists offer_topics text[];
alter table profiles add column if not exists seek_topics text[];
alter table profiles add column if not exists search_due timestamptz not null default now();
create index if not exists profiles_due on profiles(search_due) where not demo;
create index if not exists profiles_offer_topics on profiles using gin(offer_topics) where not demo;
create index if not exists profiles_seek_topics on profiles using gin(seek_topics) where not demo;

alter table proposals add column if not exists retired_at timestamptz;
alter table proposals add column if not exists suggestion_id text;
create unique index if not exists intro_request_pair on proposals
  (least(profile_a,profile_b),greatest(profile_a,profile_b))
  where suggestion_id is not null and retired_at is null;
create index if not exists existing_intro_pair on proposals
  (least(profile_a,profile_b),greatest(profile_a,profile_b)) where retired_at is null;
create index if not exists inbox_by_a on proposals(profile_a, created_at desc);
create index if not exists inbox_by_b on proposals(profile_b, created_at desc);

create table if not exists match_suggestions (
  id text primary key,
  member_id text not null references profiles(id) on delete cascade,
  peer_id text not null references profiles(id) on delete cascade,
  member_rev integer not null,
  peer_rev integer not null,
  eligible boolean not null,
  rank_value integer not null,
  evidence jsonb not null,
  dismissed_at timestamptz,
  asked_at timestamptz,
  answer text check (answer in ('yes','no','discuss')),
  expires_at timestamptz not null,
  check (member_id <> peer_id),
  unique (member_id,peer_id)
);
create index if not exists suggestions_by_peer on match_suggestions(peer_id);
create unique index if not exists one_question_per_pair on match_suggestions
  (least(member_id,peer_id),greatest(member_id,peer_id),
   (case when member_id<peer_id then member_rev else peer_rev end),
   (case when member_id<peer_id then peer_rev else member_rev end))
  where asked_at is not null;
create index if not exists suggestions_rank on match_suggestions(member_id, rank_value desc) where eligible;

create or replace function pairc_brief_change() returns trigger language plpgsql as $$
begin
  if (new.role,new.offer,new.seek,new.conditions)
      is distinct from (old.role,old.offer,old.seek,old.conditions) then
    new.match_rev := old.match_rev + 1;
    new.search_due := now();
    -- Do not carry consent across a change of terms. Retain the original rows for audit.
    update proposals p set retired_at=now()
      where (p.profile_a=old.id or p.profile_b=old.id) and not p.demo and p.retired_at is null
        and (p.status_a='pending' or p.status_b='pending')
        and p.status_a in ('pending','accepted') and p.status_b in ('pending','accepted')
        and p.dispute_status=''
        and not exists (select 1 from onchain_intros i where i.proposal_id=p.id
                            or (i.commitment<>'' and lower(i.commitment)=lower(p.commitment)));
  end if;
  return new;
end $$;
drop trigger if exists pairc_brief_revision on profiles;
create trigger pairc_brief_revision before update of role,offer,seek,conditions on profiles
for each row when (not old.demo) execute function pairc_brief_change();
