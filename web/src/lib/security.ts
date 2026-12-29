import { createHash } from "node:crypto";
import { sql } from "./db";
import { publicOrigin } from "./publicOrigin";

export function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  return !!origin && origin === publicOrigin(request) && request.headers.get("sec-fetch-site") !== "cross-site";
}
export async function withinLimit(subject: string, bucket: string, max: number, period: "minute" | "day" = "minute") {
  const rows = await sql(
    `insert into request_windows as w(subject,bucket,window_start,hits)
 values ($1,$2,date_trunc($4::text,now(),'UTC'),1)
 on conflict (subject,bucket) do update set window_start=excluded.window_start,
 hits=case when w.window_start=excluded.window_start then w.hits+1 else 1 end
 where w.window_start<>excluded.window_start or w.hits<$3 returning hits`,
    [createHash("sha256").update(subject).digest("hex"), bucket, max, period],
  );
  return rows.length === 1;
}
export async function allowSignin(request: Request, kind: "nonce" | "verify") {
  const client = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : null;
  return withinLimit(client || "shared-signin", "auth-" + kind, client ? 20 : 240);
}
export type EventKind =
  | "login"
  | "additional_login"
  | "logout"
  | "logout_all"
  | "agent_created"
  | "agent_revoked"
  | "permissions_changed"
  | "contact_changed"
  | "rate_limited"
  | "oauth_connected"
  | "oauth_revoked"
  | "contact_shared";
export async function securityEvent(owner: string, kind: EventKind) {
  await sql("insert into security_events(owner_key,kind) values ($1,$2)", [owner, kind]);
}
export async function securityFeed(owner: string) {
  return sql<{ id: string; kind: EventKind; createdAt: string }>(
    `select id,kind,created_at as "createdAt" from security_events
 where owner_key=$1 and created_at>now()-interval '30 days' order by created_at desc limit 15`,
    [owner],
  );
}
export async function pruneSecurity() {
  await sql("delete from wallet_sessions where expires_at<=now()");
  await sql("delete from security_events where created_at<now()-interval '30 days'");
  await sql("delete from request_windows where window_start<now()-interval '1 day'");
}
