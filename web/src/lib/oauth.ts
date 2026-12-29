import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import {securityEvent} from "./security";
import { hashSecret } from "./agentTokens";

const ACCESS_TTL_SEC = 60 * 60;
const REFRESH_TTL_SEC = 60 * 60 * 24 * 30;
const CODE_TTL_SEC = 5 * 60;

export type OAuthGrant = {
  id: string;
  ownerKey: string;
  clientId: string;
  allowRespond: boolean;
  resource: string;
};

function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function redirectAllowed(registered: string[], requested: string): boolean {
  if (registered.includes(requested)) return true;
  let want: URL;
  try {
    want = new URL(requested);
  } catch {
    return false;
  }
  if (want.protocol !== "http:") return false;
  if (want.hostname !== "localhost" && want.hostname !== "127.0.0.1") return false;
  return registered.some((item) => {
    try {
      const have = new URL(item);
      return (
        have.protocol === "http:" &&
        have.hostname === want.hostname &&
        have.pathname === want.pathname &&
        (have.hostname === "localhost" || have.hostname === "127.0.0.1")
      );
    } catch {
      return false;
    }
  });
}

export async function registerClient(clientName: string, redirectUris: string[]) {
  const clientId = randomUUID();
  await sql("insert into oauth_clients (client_id, client_name, redirect_uris) values ($1,$2,$3)", [
    clientId,
    clientName.slice(0, 120),
    JSON.stringify(redirectUris),
  ]);
  return clientId;
}

export async function readClient(clientId: string): Promise<{ clientId: string; clientName: string; redirectUris: string[] } | null> {
  const [row] = await sql<{ client_id: string; client_name: string; redirect_uris: string }>(
    "select client_id, client_name, redirect_uris from oauth_clients where client_id=$1",
    [clientId],
  );
  if (!row) return null;
  return { clientId: row.client_id, clientName: row.client_name, redirectUris: JSON.parse(row.redirect_uris) as string[] };
}

export async function issueCode(input: {
  clientId: string;
  ownerKey: string;
  redirectUri: string;
  codeChallenge: string;
  resource: string;
  allowRespond: boolean;
}) {
  const code = randomBytes(32).toString("base64url");
  await sql(
    `insert into oauth_codes (digest, client_id, owner_key, redirect_uri, code_challenge, resource, allow_respond, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7, now() + make_interval(secs => $8))`,
    [
      hashSecret(code),
      input.clientId,
      input.ownerKey,
      input.redirectUri,
      input.codeChallenge,
      input.resource,
      input.allowRespond,
      CODE_TTL_SEC,
    ],
  );
  return code;
}

async function mintGrant(clientId: string, ownerKey: string, allowRespond: boolean, resource: string) {
  const access = `pairc_oa_${randomBytes(32).toString("base64url")}`;
  const refresh = `pairc_or_${randomBytes(32).toString("base64url")}`;
  const id = randomUUID();
  await sql(
    `insert into oauth_grants
      (id, client_id, owner_key, access_digest, refresh_digest, allow_respond, resource, access_expires_at, refresh_expires_at)
     values ($1,$2,$3,$4,$5,$6,$7, now() + make_interval(secs => $8), now() + make_interval(secs => $9))`,
    [id, clientId, ownerKey, hashSecret(access), hashSecret(refresh), allowRespond, resource, ACCESS_TTL_SEC, REFRESH_TTL_SEC],
  );
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: "Bearer",
    expires_in: ACCESS_TTL_SEC,
    scope: allowRespond ? "pairc:read pairc:respond" : "pairc:read",
    resource,
  };
}

export async function exchangeCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  verifier: string;
  resource: string;
}) {
  const [row] = await sql<{
    digest: string;
    client_id: string;
    owner_key: string;
    redirect_uri: string;
    code_challenge: string;
    resource: string;
    allow_respond: boolean;
  }>(
    `update oauth_codes set used_at=now()
     where digest=$1 and used_at is null and expires_at > now()
     returning digest, client_id, owner_key, redirect_uri, code_challenge, resource, allow_respond`,
    [hashSecret(input.code)],
  );
  if (!row) return null;
  if (row.client_id !== input.clientId || row.redirect_uri !== input.redirectUri) return null;
  if (!input.resource || input.resource !== row.resource) return null;
  if (!safeEqual(row.code_challenge, pkceChallenge(input.verifier))) return null;
  const grant=await mintGrant(row.client_id, row.owner_key, Boolean(row.allow_respond), row.resource);
  await securityEvent(row.owner_key,"oauth_connected");
  return grant;
}

export async function refreshGrant(refreshToken: string, clientId: string, resource: string) {
  const [row] = await sql<{ id: string; owner_key: string; allow_respond: boolean; resource: string }>(
    `update oauth_grants set revoked_at=now()
     where refresh_digest=$1 and client_id=$2 and revoked_at is null and refresh_expires_at > now()
     returning id, owner_key, allow_respond, resource`,
    [hashSecret(refreshToken), clientId],
  );
  if (!row) return null;
  if (resource && row.resource && resource !== row.resource) return null;
  return mintGrant(clientId, row.owner_key, Boolean(row.allow_respond), row.resource || resource);
}

export type OAuthConnection = {
  id: string;
  clientId: string;
  clientName: string;
  allowRespond: boolean;
  resource: string;
  accessExpiresAt: string;
  refreshExpiresAt: string;
};

export async function listOAuthConnections(ownerKey: string): Promise<OAuthConnection[]> {
  const rows = await sql<{
    id: string;
    client_id: string;
    client_name: string | null;
    allow_respond: boolean;
    resource: string;
    access_expires_at: string | Date;
    refresh_expires_at: string | Date;
  }>(
    `select g.id, g.client_id, c.client_name, g.allow_respond, g.resource, g.access_expires_at, g.refresh_expires_at
     from oauth_grants g
     left join oauth_clients c on c.client_id = g.client_id
     where g.owner_key=$1 and g.revoked_at is null and g.refresh_expires_at > now()
     order by g.refresh_expires_at desc`,
    [ownerKey],
  );
  return rows.map((row) => ({
    id: row.id,
    clientId: row.client_id,
    clientName: row.client_name?.trim() || "Connected agent",
    allowRespond: Boolean(row.allow_respond),
    resource: row.resource || "",
    accessExpiresAt: new Date(row.access_expires_at).toISOString(),
    refreshExpiresAt: new Date(row.refresh_expires_at).toISOString(),
  }));
}

export async function revokeOAuthConnection(ownerKey: string, id: string): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    "update oauth_grants set revoked_at=now() where id=$1 and owner_key=$2 and revoked_at is null returning id",
    [id, ownerKey],
  );
  return rows.length === 1;
}

export async function setOAuthConnectionRespond(ownerKey: string, id: string, allowRespond: boolean): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    "update oauth_grants set allow_respond=$3 where id=$1 and owner_key=$2 and revoked_at is null returning id",
    [id, ownerKey, allowRespond],
  );
  return rows.length === 1;
}

export async function lookupOAuthAccess(token: string): Promise<OAuthGrant | null> {
  if (!/^pairc_oa_[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [row] = await sql<{ id: string; owner_key: string; client_id: string; allow_respond: boolean; resource: string }>(
    `select id, owner_key, client_id, allow_respond, resource from oauth_grants
     where access_digest=$1 and revoked_at is null and access_expires_at > now()`,
    [hashSecret(token)],
  );
  if (!row) return null;
  return {
    id: row.id,
    ownerKey: row.owner_key,
    clientId: row.client_id,
    allowRespond: Boolean(row.allow_respond),
    resource: row.resource || "",
  };
}
