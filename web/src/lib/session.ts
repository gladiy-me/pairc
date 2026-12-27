import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { sql } from "./db";

const COOKIE = "pairc_session";
const MAX_AGE_SEC = 60 * 60 * 24 * 7;
const cache = globalThis as unknown as { paircSessionSecret?: Promise<string> };

type SessionPayload = { address: string; exp: number };

function productionHost(): boolean {
  return (
    process.env.NODE_ENV === "production" ||
    (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" ||
    (process.env.VERCEL?.trim() ?? "") !== ""
  );
}

async function sessionSecret(): Promise<string> {
  const fromEnv = process.env.SESSION_SECRET?.trim() ?? "";
  if (fromEnv.length >= 32) return fromEnv;
  if (!productionHost() && fromEnv.length === 0) {
    // Local and test runs only. Published hosts persist a generated secret instead.
    cache.paircSessionSecret ??= Promise.resolve(randomBytes(32).toString("hex"));
    return cache.paircSessionSecret;
  }
  cache.paircSessionSecret ??= loadOrCreateSecret().catch((error: unknown) => {
    cache.paircSessionSecret = undefined;
    throw error;
  });
  return cache.paircSessionSecret;
}

async function loadOrCreateSecret(): Promise<string> {
  const existing = await sql<{ value: string }>("select value from app_secrets where name = $1", ["session"]);
  if (existing[0]?.value && existing[0].value.length >= 32) return existing[0].value;
  const value = randomBytes(32).toString("hex");
  await sql("insert into app_secrets (name, value) values ($1, $2) on conflict (name) do nothing", ["session", value]);
  const stored = await sql<{ value: string }>("select value from app_secrets where name = $1", ["session"]);
  if (!stored[0]?.value) throw new Error("session secret unavailable");
  return stored[0].value;
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function createSessionCookie(address: string, secure: boolean): Promise<string> {
  const payload: SessionPayload = {
    address: address.toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + MAX_AGE_SEC,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const token = `${body}.${sign(body, await sessionSecret())}`;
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
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)pairc_session=([^;]+)/);
  if (!match) return null;
  let token: string;
  try {
    token = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = sign(body, await sessionSecret());
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!/^0x[a-f0-9]{40}$/.test(payload.address)) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload.address;
  } catch {
    return null;
  }
}
