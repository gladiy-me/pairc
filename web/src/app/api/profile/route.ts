import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { runMatching, upsertProfile } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const displayName = str(body.displayName, 80);
  const offer = str(body.offer, 800);
  const seek = str(body.seek, 800);
  if (!displayName || !offer || !seek) return bad("Name, what you offer, and who you need are required.");
  const profile = await upsertProfile(viewer.key, {
    displayName,
    role: str(body.role, 40) || "Arc builder",
    offer,
    seek,
    contact: str(body.contact, 120),
    wallet: str(body.wallet, 80),
    agentId: str(body.agentId, 40),
    locale: "en",
  });
  const proposals = await runMatching(viewer.key);
  return json({ profile, proposalsCreated: proposals.length });
}
