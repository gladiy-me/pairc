import { allowMatch } from "@/lib/quota";
import { json, requireViewer } from "@/lib/http";
import { discoveryFor, searchFor } from "@/lib/discovery";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json(await discoveryFor(viewer.key));
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (!(await allowMatch(viewer.key))) return json({ error: "Matching limit reached. Try again next minute." }, 429);
  await searchFor(viewer.key);
  return json({ ...(await discoveryFor(viewer.key)), proposalsCreated: 0 });
}
