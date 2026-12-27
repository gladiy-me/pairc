import { randomBytes, createHash } from "node:crypto";
import { sql } from "./db";

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function grant(owner: string) {
  const token = randomBytes(32).toString("base64url");
  await sql(
    "insert into agent_access (owner_key,digest,expires_at) values ($1,$2,now()+interval '24 hours') on conflict (owner_key) do update set digest=excluded.digest,expires_at=excluded.expires_at",
    [owner, digest(token)],
  );
  return token;
}
export async function revoke(owner: string) {
  await sql("delete from agent_access where owner_key=$1", [owner]);
}
export async function agentOwner(token: string) {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const [row] = await sql<{ owner_key: string }>(
    "select owner_key from agent_access where digest=$1 and expires_at>now()",
    [digest(token)],
  );
  return row?.owner_key ?? null;
}
