import {
  createAgentToken,
  listAgentTokens,
  listMcpCalls,
  revokeAgentToken,
  setAgentTokenRespond,
} from "@/lib/agentTokens";
import {securityEvent} from "@/lib/security";
import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { mcpResourceUrl } from "@/lib/publicOrigin";

export const dynamic = "force-dynamic";

function sameOrigin(request: Request): boolean {
  if (request.headers.get("content-type") !== "application/json") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  if (process.env.PAIRC_ORIGIN?.trim()) return origin === new URL(process.env.PAIRC_ORIGIN).origin;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({
    mcpUrl: mcpResourceUrl(request),
    tokens: await listAgentTokens(viewer.key),
    calls: await listMcpCalls(viewer.key),
  });
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (!sameOrigin(request)) return bad("Invalid origin", 403);
  const body = await readJson(request);
  const action = str(body.action, 20);
  if (action === "create") {
    const created = await createAgentToken(viewer.key, str(body.name, 80), body.allowRespond === true);
    await securityEvent(viewer.key,"agent_created");
    return json({ ...created, mcpUrl: mcpResourceUrl(request) });
  }
  const id = str(body.id, 80);
  if (!id) return bad("id required");
  if (action === "revoke") {
    const revoked = await revokeAgentToken(viewer.key, id);
    if(revoked)await securityEvent(viewer.key,"agent_revoked");
    return revoked ? json({ revoked: true }) : bad("Token not found", 404);
  }
  if (action === "permission") {
    const updated = await setAgentTokenRespond(viewer.key, id, body.allowRespond === true);
    if(updated)await securityEvent(viewer.key,"permissions_changed");
    return updated ? json({ updated: true }) : bad("Token not found", 404);
  }
  return bad("Unknown action");
}
