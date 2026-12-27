import { getMatchProvider } from "@/lib/match";
import { getProfileByOwner } from "@/lib/store";
import { json, requireViewer } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const profile = await getProfileByOwner(viewer.key);
  return json({
    viewer: { name: viewer.name, simulated: viewer.simulated },
    profile,
    matcher: getMatchProvider().name,
    contractsDeployed: Boolean(process.env.PAIRC_INTRO_ESCROW?.trim()),
  });
}
