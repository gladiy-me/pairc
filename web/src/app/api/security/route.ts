import { json, requireViewer } from "@/lib/http";
import { securityFeed } from "@/lib/security";
export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({ events: await securityFeed(viewer.key), walletSession: viewer.key.startsWith("wallet:") });
}
