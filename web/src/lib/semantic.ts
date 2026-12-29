import { privateText } from "./privateText";
import { sql } from "./db";

const dimension = 1536;

export async function embedBriefs(input: string[], request: typeof fetch = fetch): Promise<number[][]> {
  const endpoint = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await request(endpoint + "/embeddings", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + process.env.OPENAI_API_KEY },
    body: JSON.stringify({ input, model: "text-embedding-3-small", dimensions: dimension }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw Error("Embedding service unavailable");
  const { data } = (await res.json()) as { data: { index: number; embedding: number[] }[] };
  if (!Array.isArray(data) || data.length !== input.length) throw Error("Incomplete embedding batch");
  return data
    .sort((a, b) => a.index - b.index)
    .map(({ index, embedding }, i) => {
      if (
        index !== i ||
        !Array.isArray(embedding) ||
        embedding.length !== dimension ||
        !embedding.every(Number.isFinite)
      )
        throw Error("Invalid embedding");
      return embedding;
    });
}

// This optional path requires scripts/enable-match-vectors.sql. Keep local PGlite usable without extensions.
export async function semanticCandidates(member: string): Promise<string[]> {
  if (process.env.PAIRC_MATCH_EMBEDDINGS !== "true" || !process.env.OPENAI_API_KEY?.trim()) return [];
  try {
    const [table] = await sql<{ ready: boolean }>("select to_regclass('match_vectors') is not null as ready");
    if (!table?.ready) return [];
    // Bounded backfill on the active member plus missing revisions, one request per batch.
    const stale = await sql<{ id: string; name: string; match_rev: number; offer: string; seek: string }>(
      `
 select p.id,p.display_name as name,p.match_rev,p.offer,p.seek from profiles p left join match_vectors v on v.profile_id=p.id
 where not p.demo and p.external_ai and (v.rev is distinct from p.match_rev)
 order by (p.id=$1) desc, p.updated_at desc limit 12`,
      [member],
    );
    if (stale.length) {
      const vectors = await embedBriefs(
        stale.flatMap((p) => [privateText(p.offer, p.name), privateText(p.seek, p.name)]),
      );
      await sql(
        `insert into match_vectors(profile_id,rev,offer,seek)
    select e.id,e.rev,e.offer::vector,e.seek::vector from jsonb_to_recordset($1::jsonb) as e(id text,rev int,offer text,seek text)
    join profiles p on p.id=e.id and p.match_rev=e.rev and p.external_ai
    on conflict(profile_id) do update set rev=excluded.rev,offer=excluded.offer,seek=excluded.seek where match_vectors.rev<excluded.rev`,
        [
          JSON.stringify(
            stale.map((p, i) => ({
              id: p.id,
              rev: p.match_rev,
              offer: JSON.stringify(vectors[i * 2]),
              seek: JSON.stringify(vectors[i * 2 + 1]),
            })),
          ),
        ],
      );
    }
    const peers = await sql<{ id: string }>(
      `with nearest as (
   select profile_id,rev,seek,offer from match_vectors where profile_id<>$1
   order by offer <=> (select seek from match_vectors where profile_id=$1) limit 40
 ) select n.profile_id as id from nearest n join profiles p on p.id=n.profile_id and p.match_rev=n.rev
 join match_vectors me on me.profile_id=$1 join profiles mine on mine.id=me.profile_id and mine.match_rev=me.rev
 where not p.demo and mine.external_ai and p.external_ai and (n.offer <=> me.seek) < 0.8 and (n.seek <=> me.offer) < 0.8
 order by greatest(n.offer <=> me.seek,n.seek <=> me.offer) limit 20`,
      [member],
    );
    return peers.map((p) => p.id);
  } catch {
    console.warn("Semantic search unavailable. Using local topics.");
    return [];
  }
}
