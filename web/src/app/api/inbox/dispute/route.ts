import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { disputeSpam } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const proposalId = str(body.proposalId, 80);
  if (!proposalId) return bad("proposalId required");
  try {
    await disputeSpam(viewer.key, proposalId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    const status = message === "forbidden" ? 403 : 400;
    return bad(message, status);
  }
  return json({ ok: true });
}
