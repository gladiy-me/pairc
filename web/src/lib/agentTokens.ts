import { createHash, randomBytes, randomUUID } from "node:crypto";
import { sql } from "./db";

export type AgentTokenRecord = {
  id: string;
  ownerKey: string;
  name: string;
  allowRespond: boolean;
  createdAt: string;
  lastUsedAt: string | null;
};

export type AgentCall = {
  id: string;
  tokenId: string;
  tool: string;
  ok: boolean;
  createdAt: string;
};

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export function mcpRateLimit(): number {
  const raw = Number(process.env.PAIRC_MCP_RATE_LIMIT ?? "60");
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 60;
}

export async function createAgentToken(ownerKey: string, name: string, allowRespond: boolean) {
  const token = `pairc_${randomBytes(32).toString("base64url")}`;
  const id = randomUUID();
  const label = name.trim().slice(0, 80) || "Agent token";
  await sql(
    "insert into agent_tokens (id, owner_key, name, digest, allow_respond) values ($1,$2,$3,$4,$5)",
    [id, ownerKey, label, digest(token), allowRespond],
  );
  return { id, token, name: label, allowRespond };
}

export async function listAgentTokens(ownerKey: string): Promise<AgentTokenRecord[]> {
  const rows = await sql<{
    id: string;
    owner_key: string;
    name: string;
    allow_respond: boolean;
    created_at: string | Date;
    last_used_at: string | Date | null;
  }>(
    "select id, owner_key, name, allow_respond, created_at, last_used_at from agent_tokens where owner_key=$1 and revoked_at is null order by created_at desc",
    [ownerKey],
  );
  return rows.map((row) => ({
    id: row.id,
    ownerKey: row.owner_key,
    name: row.name,
    allowRespond: Boolean(row.allow_respond),
    createdAt: new Date(row.created_at).toISOString(),
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
  }));
}

export async function revokeAgentToken(ownerKey: string, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    "update agent_tokens set revoked_at=now() where id=$1 and owner_key=$2 and revoked_at is null returning id",
    [id, ownerKey],
  );
  return rows.length === 1;
}

export async function setAgentTokenRespond(ownerKey: string, id: string, allowRespond: boolean): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    "update agent_tokens set allow_respond=$3 where id=$1 and owner_key=$2 and revoked_at is null returning id",
    [id, ownerKey, allowRespond],
  );
  return rows.length === 1;
}

export async function lookupAgentToken(token: string): Promise<AgentTokenRecord | null> {
  if (!/^pairc_[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const rows = await sql<{
    id: string;
    owner_key: string;
    name: string;
    allow_respond: boolean;
    created_at: string | Date;
    last_used_at: string | Date | null;
  }>(
    "select id, owner_key, name, allow_respond, created_at, last_used_at from agent_tokens where digest=$1 and revoked_at is null",
    [digest(token)],
  );
  const row = rows[0];
  if (!row) return null;
  await sql("update agent_tokens set last_used_at=now() where id=$1", [row.id]);
  return {
    id: row.id,
    ownerKey: row.owner_key,
    name: row.name,
    allowRespond: Boolean(row.allow_respond),
    createdAt: new Date(row.created_at).toISOString(),
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
  };
}

export async function allowMcpCall(subject: string): Promise<boolean> {
  const limit = mcpRateLimit();
  const rows = await sql(
    `insert into agent_rate_limits as q (subject, window_start, hits)
     values ($1, date_trunc('minute', now()), 1)
     on conflict (subject) do update set
       hits = case when q.window_start = excluded.window_start then q.hits + 1 else 1 end,
       window_start = excluded.window_start
     where q.window_start <> excluded.window_start or q.hits < $2
     returning hits`,
    [subject, limit],
  );
  return rows.length === 1;
}

export async function logMcpCall(tokenId: string, ownerKey: string, tool: string, ok: boolean) {
  await sql("insert into agent_token_calls (id, token_id, owner_key, tool, ok) values ($1,$2,$3,$4,$5)", [
    randomUUID(),
    tokenId,
    ownerKey,
    tool.slice(0, 80),
    ok,
  ]);
}

export async function listMcpCalls(ownerKey: string, limit = 20): Promise<AgentCall[]> {
  const rows = await sql<{
    id: string;
    token_id: string;
    tool: string;
    ok: boolean;
    created_at: string | Date;
  }>(
    "select id, token_id, tool, ok, created_at from agent_token_calls where owner_key=$1 order by created_at desc limit $2",
    [ownerKey, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    tokenId: row.token_id,
    tool: row.tool,
    ok: Boolean(row.ok),
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export function hashSecret(value: string): string {
  return digest(value);
}
