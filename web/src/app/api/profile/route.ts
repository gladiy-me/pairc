import { allowMatch } from "@/lib/quota";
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
  try {
    const profile = await upsertProfile(viewer.key, {
      displayName,
      role: str(body.role, 40) || "Arc builder",
      offer,
      seek,
      contact: str(body.contact, 120),
      wallet: str(body.wallet, 80),
      agentId: "agentId" in body ? str(body.agentId, 78) : undefined,
      locale: "en",
    });
    if (!(await allowMatch(viewer.key))) {
      return json({
        profile,
        proposalsCreated: 0,
        matchingSkipped: true,
        note: "Profile saved. Matching limit reached. Try again next minute.",
      });
    }
    const proposals = await runMatching(viewer.key);
    return json({ profile, proposalsCreated: proposals.length });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "failed");
  }
}
