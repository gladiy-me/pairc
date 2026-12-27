import { readViewer, type Viewer } from "./viewer";

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const viewer = await readViewer(request);
  if (!viewer.verified) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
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
