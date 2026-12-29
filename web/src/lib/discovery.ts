import { privateText } from "./privateText";
import { MockMatchProvider } from "./match";
import { randomUUID } from "node:crypto";
import { sql } from "./db";
import {
  compareConditions,
  evidence,
  shared,
  topics,
  type Discovery,
  type Suggestion,
  type Answer,
  type Check,
} from "./fit";
import { getMatchProvider, negotiate, type MatchProvider } from "./match";
import { semanticCandidates } from "./semantic";
import { profilePreview } from "./portrait";
import { commitmentFor, getProfileByOwner, reputationPair } from "./store";
import type { Profile } from "./types";

export const SHORTLIST = 20;
export const MODEL_PAIRS = 3;
const resultLimit = 5;
type Peer = Profile & { matchRev: number; offerTopics: string[]; seekTopics: string[]; quality: number };
type Evidence = {
  reason: string;
  reverse: string;
  one: number;
  two: number;
  providerA: string;
  providerB: string;
  agreed: string[];
  unknown: string[];
  question: string;
};
type CardRow = {
  peer: string;
  name: string;
  agentId: string;
  asked: boolean;
  answer: Answer | null;
  id: string;
  role: string;
  offer: string;
  evidence: Evidence;
};
type Identity = Profile & { matchRev: number };
function current(p: Profile | null): p is Identity {
  return !!p && !p.demo && typeof p.matchRev === "number";
}

// Index a bounded batch of legacy briefs. New saves already include both topic arrays.
async function backfillTopics() {
  const missing = await sql<{ id: string; offer: string; seek: string; match_rev: number }>(`
 select id,offer,seek,match_rev from profiles where not demo and (offer_topics is null or seek_topics is null)
 order by updated_at desc limit 64`);
  if (!missing.length) return;
  const batch = missing.map((p) => ({ id: p.id, rev: p.match_rev, offers: topics(p.offer), needs: topics(p.seek) }));
  await sql(
    `update profiles p set offer_topics=t.offers, seek_topics=t.needs
 from jsonb_to_recordset($1::jsonb) as t(id text,rev int,offers text[],needs text[])
 where p.id=t.id and p.match_rev=t.rev`,
    [JSON.stringify(batch)],
  );
}

const noIntro = `not exists(select 1 from proposals q where q.retired_at is null and not q.demo
 and least(q.profile_a,q.profile_b)=least(m.id,p.id) and greatest(q.profile_a,q.profile_b)=greatest(m.id,p.id))`;
const noPass = `not exists(select 1 from match_suggestions h where h.member_id=p.id and h.peer_id=m.id
 and h.member_rev=p.match_rev and h.peer_rev=m.match_rev and (h.dismissed_at is not null or h.asked_at is not null))`;
const live = `m.match_rev=s.member_rev and p.match_rev=s.peer_rev and not m.demo and not p.demo
 and s.expires_at>now() and s.dismissed_at is null and s.eligible and ${noIntro} and ${noPass}
 and (coalesce(m.conditions->>'intent','')<>'hire' or coalesce(m.conditions->>'start','9999-12-31')>=to_char(now() at time zone 'UTC','YYYY-MM-DD'))
 and (coalesce(p.conditions->>'intent','')<>'hire' or coalesce(p.conditions->>'start','9999-12-31')>=to_char(now() at time zone 'UTC','YYYY-MM-DD'))`;

async function shortlist(me: Identity) {
  await backfillTopics();
  const seek = topics(me.seek),
    offer = topics(me.offer);
  const nearest = me.externalAI ? await semanticCandidates(me.id) : [];
  const peers = await sql<Peer>(
    `
 select p.id,p.display_name as "displayName",p.external_ai as "externalAI",p.role,p.offer,p.seek,p.agent_id as "agentId",p.conditions,p.match_rev as "matchRev",
 p.offer_topics as "offerTopics",p.seek_topics as "seekTopics",
 case when r.unique_counterparties>=3 then (r.accepted+2.0)/(r.accepted+r.declined+r.spam+4.0) else 0.5 end as quality
 from profiles p join profiles m on m.id=$1 and m.match_rev=$5
 left join reputation r on r.profile_id=p.id
 where not p.demo and p.id<>m.id
 and ((p.offer_topics && $2::text[] and p.seek_topics && $3::text[]) or p.id=any($4::text[]))
 and ${noIntro} and ${noPass}
 and not exists(select 1 from match_suggestions s where s.member_id=m.id and s.peer_id=p.id
  and s.member_rev=m.match_rev and s.peer_rev=p.match_rev and (s.expires_at>now() or s.dismissed_at is not null or s.asked_at is not null))
 order by array_position($4::text[],p.id) nulls last,
  (select count(*) from unnest(p.offer_topics) t where t=any($2::text[]))+
  (select count(*) from unnest(p.seek_topics) t where t=any($3::text[])) desc,p.updated_at desc,p.id
 limit 64`,
    [me.id, seek, offer, nearest, me.matchRev],
  );
  return peers
    .flatMap((peer) => {
      const conditions = compareConditions(me.conditions, peer.conditions);
      if (!conditions) return [];
      const a = evidence(seek, peer.offerTopics),
        b = evidence(peer.seekTopics, offer);
      const vectorRank = nearest.indexOf(peer.id);
      if (!(a.passes && b.passes) && vectorRank < 0) return [];
      // The weaker direction matters more. Reputation is a small tie-breaker, neutral for newcomers.
      const fit = Math.min(a.coverage, b.coverage) * 0.55 + (a.coverage + b.coverage) * 0.225;
      const semantic = vectorRank < 0 ? 0 : 1 - vectorRank / nearest.length;
      const relevance = vectorRank < 0 ? fit : Math.max(fit, semantic * 0.75);
      const rank = Math.round(75 * relevance + 5 * Number(peer.quality) + Math.min(10, conditions.agreed.length * 3));
      return [{ peer, a, b, conditions, rank }];
    })
    .sort((a, b) => b.rank - a.rank)
    .slice(0, SHORTLIST);
}

function reason(hits: string[], model: boolean) {
  if (hits.length) return "Shared topics · " + hits.slice(0, 5).join(", ");
  return model ? "The model found a related offer. Confirm the scope before proceeding." : "Check the scope together.";
}

export async function refreshDue(ownerKey?: string) {
  // A short lease keeps overlapping workers from doing the same comparisons.
  const due = await sql<{ owner_key: string }>(
    `
     update profiles set search_due=now()+interval '10 minutes' where id in
       (select id from profiles where not demo and search_due<=now()
         and ($1::text is null or owner_key=$1)
         order by search_due,id limit 2 for update skip locked)
     returning owner_key`,
    [ownerKey ?? null],
  );
  const results = await Promise.allSettled(due.map((p) => searchFor(p.owner_key)));
  return { checked: due.length, failed: results.filter((r) => r.status === "rejected").length };
}

export async function searchFor(ownerKey: string, provider: MatchProvider = getMatchProvider()) {
  const me = await getProfileByOwner(ownerKey);
  if (!current(me)) return;
  const candidates = await shortlist(me);
  if (!me.externalAI) provider = new MockMatchProvider();
  const batch = provider.name === "mock" ? candidates : candidates.slice(0, MODEL_PAIRS);
  const evaluated = await Promise.all(
    batch.map(async ({ peer, a, b, conditions, rank }) => {
      const engine = peer.externalAI ? provider : new MockMatchProvider();
      const { scoreA, scoreB, propose } = await negotiate(
        me,
        peer,
        engine,
        engine.name === "mock" ? undefined : await reputationPair(me, peer),
      );
      // Do not publish free-form model text or the other person's private seek.
      const evidence: Evidence = {
        reason: reason(a.hits, scoreA.provider === "llm"),
        reverse: reason(b.hits, scoreB.provider === "llm"),
        providerA: scoreA.provider || "mock",
        providerB: scoreB.provider || "mock",
        one: scoreA.score,
        two: scoreB.score,
        ...conditions,
      };
      const fallback = scoreA.fallback || scoreB.fallback;
      return {
        id: randomUUID(),
        peer: peer.id,
        rev: peer.matchRev,
        eligible: propose,
        rank: rank + Math.round(Math.min(scoreA.score, scoreB.score) / 10),
        evidence,
        ttl: fallback ? 15 : 10080,
      };
    }),
  );
  if (evaluated.length)
    await sql(
      `
 insert into match_suggestions(id,member_id,peer_id,member_rev,peer_rev,eligible,rank_value,evidence,expires_at)
 select t.id,m.id,p.id,m.match_rev,p.match_rev,t.eligible,t.rank,t.evidence,now()+t.ttl*interval '1 minute'
 from jsonb_to_recordset($1::jsonb) as t(id text,peer text,rev int,eligible boolean,rank int,evidence jsonb,ttl int)
 join profiles m on m.id=$2 and m.match_rev=$3 join profiles p on p.id=t.peer and p.match_rev=t.rev
 where ${noIntro} order by p.id
 on conflict(member_id,peer_id) do update set id=excluded.id,member_rev=excluded.member_rev,peer_rev=excluded.peer_rev,
 eligible=excluded.eligible,rank_value=excluded.rank_value,evidence=excluded.evidence,expires_at=excluded.expires_at,dismissed_at=null,asked_at=null,answer=null
 where match_suggestions.member_rev<excluded.member_rev or match_suggestions.peer_rev<excluded.peer_rev
 or (match_suggestions.expires_at<=now() and match_suggestions.dismissed_at is null and match_suggestions.asked_at is null)`,
      [JSON.stringify(evaluated), me.id, me.matchRev],
    );
  await sql("update profiles set search_due=now()+interval '1 day' where id=$1 and match_rev=$2", [me.id, me.matchRev]);
}

async function suggestedRewards(me: Identity) {
  const offers = topics(me.offer);
  const rows = await sql<{ id: string; brief: string; amountUsdc: string; funded: boolean }>(
    `
 select b.id,b.brief,coalesce((o.amount::numeric/1000000)::text,b.amount_usdc) as "amountUsdc",o.status='funded' as funded
 from bounties b left join lateral(select status,amount,expires_at from onchain_bounties
   where bounty_row_id=b.id or (need_commitment<>'' and lower(need_commitment)=lower(b.need_commitment))
   order by last_block desc limit 1) o on true
 where b.poster_profile<>$1 and b.owner_key<>$2 and not b.demo and b.status='open'
 and (o.status is null or (o.status='funded' and (o.expires_at=0 or o.expires_at>extract(epoch from now()))))
 order by b.created_at desc limit 100`,
    [me.id, me.ownerKey],
  );
  return rows
    .map((r) => ({ ...r, funded: !!r.funded, hits: shared(offers, topics(r.brief)).length }))
    .filter((r) => r.hits >= 2)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map(({ id, amountUsdc, brief, funded }) => ({
      id,
      amountUsdc: amountUsdc.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""),
      brief: privateText(brief),
      funded,
    }));
}

export async function discoveryFor(ownerKey: string): Promise<Discovery> {
  const me = await getProfileByOwner(ownerKey);
  if (!current(me)) return { suggestions: [], checks: [], rewards: [], outcomes: { sent: 0, mutual: 0, paid: 0 } };
  const [rows, checks, rewards, [outcomes]] = await Promise.all([
    sql<CardRow>(
      `select s.id,p.public_id as peer,p.display_name as name,p.agent_id as "agentId",p.role,p.offer,s.evidence,s.asked_at is not null as asked,s.answer from match_suggestions s
 join profiles m on m.id=s.member_id join profiles p on p.id=s.peer_id
 where m.id=$1 and ${live} order by (s.asked_at is not null) desc,s.rank_value desc,s.id limit $2`,
      [me.id, resultLimit],
    ),
    sql<Check & { name: string }>(
      `select s.id,m.display_name as name,m.role,m.offer,s.evidence->>'question' as question,s.answer
 from match_suggestions s join profiles m on m.id=s.member_id join profiles p on p.id=s.peer_id
 where p.id=$1 and s.asked_at is not null and ${live}
 order by (s.answer is null) desc, s.asked_at desc limit 20`,
      [me.id],
    ),
    suggestedRewards(me),
    sql<Discovery["outcomes"]>(
      `select count(*)::int as sent,
 count(*) filter(where status_a='accepted' and status_b='accepted')::int as mutual,
 (select count(*)::int from onchain_bounties o where o.status='completed' and exists(
 select 1 from bounties b where not b.demo and b.poster_profile=$1 and
 (b.id=o.bounty_row_id or (o.need_commitment<>'' and lower(o.need_commitment)=lower(b.need_commitment))))) as paid
 from proposals where profile_a=$1 and not demo and suggestion_id is not null`,
      [me.id],
    ),
  ]);
  const suggestions = rows.map(({ id, peer, name, agentId, role, offer, evidence: e, asked, answer }): Suggestion => ({
    portrait: profilePreview(peer, agentId).seed,
    id,
    role: privateText(role, name),
    offer: privateText(offer, name),
    asked,
    answer,
    why: privateText(e.reason, name),
    reciprocal: privateText(e.reverse, name),
    agreed: e.agreed,
    unknown: e.unknown,
    question: e.question,
    method: e.providerA === e.providerB ? (e.providerA === "llm" ? "model" : "topics") : "mixed",
  }));
  return {
    suggestions,
    checks: checks.map(({ name, role, offer, ...rest }) => ({
      ...rest,
      role: privateText(role, name),
      offer: privateText(offer, name),
    })),
    rewards,
    outcomes,
  };
}

// A session owner must explicitly send a request. One statement rechecks both versions
// and locks both profiles in a consistent order, also for simultaneous opposite requests.
export async function decideSuggestion(
  ownerKey: string,
  id: string,
  action: "request" | "dismiss" | "ask" | "reply",
  answer?: Answer,
) {
  if (action === "reply" && !answer) return false;
  const valid = `with locked as materialized (
   select p.* from profiles p join match_suggestions s on p.id in (s.member_id,s.peer_id)
   where s.id=$1 order by p.id for update of p
 ), ready as (
   select s.* from match_suggestions s join locked m on m.id=s.member_id join locked p on p.id=s.peer_id
   where s.id=$1 and ${action === "reply" ? "p" : "m"}.owner_key=$2 and ${live} for update of s
 )`;
  if (action === "ask") {
    try {
      const asked = await sql(
        valid +
          " update match_suggestions set asked_at=now(),expires_at=now()+interval '7 days' where id in (select id from ready) and asked_at is null returning id",
        [id, ownerKey],
      );
      return asked.length === 1;
    } catch (error) {
      if ((error as { code?: string }).code === "23505") return false;
      throw error;
    }
  }
  if (action === "reply") {
    const replied = await sql(
      valid +
        " update match_suggestions set answer=$3 where id in (select id from ready) and asked_at is not null and answer is null returning id",
      [id, ownerKey, answer],
    );
    return replied.length === 1;
  }
  const rows =
    action === "dismiss"
      ? await sql(
          valid + " update match_suggestions set dismissed_at=now() where id in (select id from ready) returning id",
          [id, ownerKey],
        )
      : await sql(
          valid +
            ` insert into proposals(id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,
      provider_a,provider_b,commitment,status_a,status_b,demo,suggestion_id,share_a)
    select $3,member_id,peer_id,(evidence->>'one')::int,(evidence->>'two')::int,
      evidence->>'reason',evidence->>'reverse',evidence->>'providerA',evidence->>'providerB',$4,'accepted','pending',false,id,(select contact_rev from locked where locked.id=ready.member_id)
    from ready where (asked_at is null or answer in ('yes','discuss')) on conflict do nothing returning id`,
          [id, ownerKey, randomUUID(), commitmentFor(["intro", id, randomUUID()])],
        );
  return rows.length === 1;
}
