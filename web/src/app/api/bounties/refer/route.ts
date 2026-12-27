import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { referBounty } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const bountyId = str(body.bountyId, 80);
  const note = str(body.note, 400);
  if (!bountyId || !note) return bad("Name the bounty and the person you would introduce.");
  try {
    await referBounty(viewer.key, bountyId, note);
    return json({ ok: true });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "failed");
  }
}
