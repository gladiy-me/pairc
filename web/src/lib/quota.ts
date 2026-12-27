import { sql } from "./db";

export async function allowMatch(owner: string) {
  const rows = await sql(
    `insert into matching_limits as q (owner_key,window_start,hits)
     values ($1,date_trunc('minute',now()),1)
     on conflict (owner_key) do update set
       hits=case when q.window_start=excluded.window_start then q.hits+1 else 1 end,
       window_start=excluded.window_start
     where q.window_start<>excluded.window_start or q.hits<5 returning hits`,
    [owner],
  );
  return rows.length === 1;
}
