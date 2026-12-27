import { allowMatch } from "@/lib/quota";
import { json, requireViewer } from "@/lib/http";
import { runMatching } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (!(await allowMatch(viewer.key))) return json({ error: "Matching limit reached. Try again next minute." }, 429);
  const proposals = await runMatching(viewer.key);
  return json({ proposalsCreated: proposals.length });
}
