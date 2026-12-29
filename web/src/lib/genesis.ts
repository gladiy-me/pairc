import { sql } from "./db";

export const CAPACITY = 100;
export type Genesis = {
  capacity: number;
  remaining: number;
  number: number | null;
  profile: string | null;
  signedIn: boolean;
};

export async function membership(owner: string | null): Promise<Genesis> {
  const [row] = await sql<Pick<Genesis, "number" | "profile"> & { taken: number }>(
    `
    select tally.taken, g.number, p.public_id as profile
    from (select count(*)::int as taken from genesis_members) tally
    left join profiles p on p.owner_key = $1 and not p.demo
      and btrim(p.display_name) <> '' and btrim(p.offer) <> '' and btrim(p.seek) <> ''
    left join genesis_members g on g.profile_id = p.id`,
    [owner],
  );
  return {
    capacity: CAPACITY,
    remaining: CAPACITY - row.taken,
    number: row.number,
    profile: row.profile,
    signedIn: !!owner,
  };
}

export async function joinGenesis(owner: string, expected: string) {
  const [result] = await sql<{ number: number | null }>("select pairc_join_genesis($1, $2::uuid) as number", [
    owner,
    expected,
  ]);
  return result.number;
}
