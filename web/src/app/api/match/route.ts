import { json, requireViewer } from "@/lib/http";
import { getProfileByOwner, runMatching } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const profile = await getProfileByOwner(viewer.key);
  const locale = profile?.locale ?? "ru";
  const proposals = await runMatching(viewer.key, locale);
  return json({ proposalsCreated: proposals.length });
}
