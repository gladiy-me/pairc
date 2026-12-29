import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";
const COOKIE = "pairc_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 7;
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
function tokenId(request: Request) {
  const token = request.headers.get("cookie")?.match(/(?:^|;\s*)pairc_session=([\w-]{43})(?:;|$)/)?.[1];
  return token ? digest(token) : null;
}

export async function createSessionCookie(address: string, secure: boolean) {
  const token = randomBytes(32).toString("base64url");
  await sql(
    `with created as (
 insert into wallet_sessions(digest,address,expires_at) values ($1,$2,now()+interval '7 days') returning address
 ) insert into security_events(owner_key,kind) select 'wallet:'||address,
 case when exists(select 1 from wallet_sessions where address=$2 and expires_at>now())
 then 'additional_login' else 'login' end from created`,
    [digest(token), address.toLowerCase()],
  );
  const parts = [`${COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${MAX_AGE_SEC}`];
  if (secure || process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(secure: boolean): string {
  const parts = [`${COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (secure || process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export function requestIsSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

export async function readSessionAddress(request: Request): Promise<string | null> {
  const id = tokenId(request);
  if (!id) return null;
  const [session] = await sql<{ address: string }>(
    "select address from wallet_sessions where digest=$1 and expires_at>now()",
    [id],
  );
  return session?.address ?? null;
}
export async function revokeSession(request: Request, all = false) {
  const id = tokenId(request);
  if (!id) return false;
  const rows = await sql(
    `with removed as (
 delete from wallet_sessions where address=(select address from wallet_sessions where digest=$1 and expires_at>now())
 and ($2::boolean or digest=$1) returning address)
 insert into security_events(owner_key,kind) select distinct 'wallet:'||address,$3::text from removed returning id`,
    [id, all, all ? "logout_all" : "logout"],
  );
  return rows.length > 0;
}
