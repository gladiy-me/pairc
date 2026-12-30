import { sql } from "@/lib/db";
import { circleConfigured } from "@/lib/circleWallets";
import { escrowsDeployed } from "@/lib/deployments";
import { getMatchProvider } from "@/lib/match";
import { getProfileByOwner, ownerView } from "@/lib/store";
import { json, requireViewer } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const profile = await getProfileByOwner(viewer.key, true);
  const [wallet] = profile
    ? await sql<{ circle_address: string; registration_tx: string | null; agent_id: string }>(
        "select circle_address,registration_tx,agent_id from profiles where owner_key=$1",
        [viewer.key],
      )
    : [];
  return json({
    registrationTx: profile && wallet?.agent_id === profile.agentId ? wallet.registration_tx : null,
    circleAddress: wallet?.circle_address || null,
    canProvision: !viewer.simulated && circleConfigured() && Boolean(process.env.CIRCLE_WALLET_SET_ID?.trim()),
    viewer: {
      name: viewer.name,
      simulated: viewer.simulated,
      address: viewer.key.startsWith("wallet:") ? viewer.key.slice(7) : undefined,
    },
    profile: profile ? ownerView(profile) : null,
    matcher: getMatchProvider().name,
    contractsDeployed: escrowsDeployed(),
    circleWallets: circleConfigured() ? "circle" : "fallback",
  });
}
