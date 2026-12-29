import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { approveContact, respond } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const proposalId = str(body.proposalId, 80);
  const decision = str(body.decision, 20);
  if (!proposalId) return bad("proposalId required");
  if ((decision === "accepted" || decision === "share") && body.confirmShare !== true)
    return bad("Confirm sharing your profile and contact first.");
  if (decision === "share") {
    try {
      await approveContact(viewer.key, proposalId);
      return json({ ok: true });
    } catch {
      return bad("Cannot confirm this introduction.", 409);
    }
  }
  if (decision !== "accepted" && decision !== "declined" && decision !== "spam") {
    return bad("decision must be accepted, declined, or spam");
  }
  try {
    await respond(viewer.key, proposalId, decision);
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    const status = message === "forbidden" ? 403 : 400;
    return bad("Cannot change this introduction.", status);
  }
  return json({ ok: true });
}
