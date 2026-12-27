import { requireViewer, json, bad } from "@/lib/http";
import { grant, revoke, agentOwner } from "@/lib/access";
import { getProfileByOwner, inboxFor } from "@/lib/store";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const origin = new URL(process.env.PAIRC_ORIGIN || request.url).origin;
  if (request.headers.get("origin") !== origin || request.headers.get("content-type") !== "application/json")
    return bad("Invalid origin", 403);
  const action = (await request.json().catch(() => null))?.action;
  if (action === "grant") return json({ token: await grant(viewer.key) });
  if (action === "revoke") {
    await revoke(viewer.key);
    return json({ revoked: true });
  }
  return bad("Unknown action");
}

export async function GET(request: Request) {
  const key = await agentOwner(request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1] || "");
  if (!key) return bad("Access expired or revoked", 401);
  const view = new URL(request.url).searchParams.get("view");
  if (view === "profile") {
    const p = await getProfileByOwner(key);
    return json(p ? { displayName: p.displayName, role: p.role, offer: p.offer, seek: p.seek } : null);
  }
  if (view === "inbox")
    return json(
      (await inboxFor(key)).map((p) => ({
        id: p.id,
        name: p.other.displayName,
        reason: p.myRationale,
        status: p.myStatus,
        sample: p.demo,
      })),
    );
  return bad("Unknown view");
}
