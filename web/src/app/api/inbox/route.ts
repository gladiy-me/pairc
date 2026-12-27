import { json, requireViewer } from "@/lib/http";
import { inboxFor } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const items = await inboxFor(viewer.key);
  return json({ items });
}
