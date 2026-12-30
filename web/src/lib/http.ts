import { sameSite, withinLimit, securityEvent } from "./security";
import { readViewer, type Viewer } from "./viewer";

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const viewer = await readViewer(request);
  if (!viewer.verified) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const path = new URL(request.url).pathname;
  const write = request.method === "POST";
  if (write && !sameSite(request)) return bad("Invalid origin", 403);
  const sensitive = [
    "/api/match/decision",
    "/api/bounties",
    "/api/bounties/refer",
    "/api/inbox/respond",
    "/api/agent/tokens",
    "/api/profile",
    "/api/genesis",
    "/api/agent/registration",
  ].includes(path);
  const limit = write
    ? sensitive
      ? 10
      : 30
    : ["/api/reputation", "/api/bounties", "/api/inbox", "/api/match"].includes(path)
      ? 25
      : 90;
  if (!(await withinLimit(viewer.key, request.method + ":" + path, limit))) {
    if (await withinLimit(viewer.key, "warn", 1)) await securityEvent(viewer.key, "rate_limited");
    return bad("Too many requests. Try again in a minute.", 429);
  }
  return viewer;
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function bad(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = (await request.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object") return {};
  return body as Record<string, unknown>;
}

export function str(value: unknown, max = 800): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
