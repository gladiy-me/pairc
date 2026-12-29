import { chainSnapshot } from "@/lib/deployments";
import { json, requireViewer } from "@/lib/http";
import { depositsForWallet } from "@/lib/chainIndex";
import { getProfileByOwner } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const chain = chainSnapshot();
  if (new URL(request.url).searchParams.get("mine") !== "1") return json(chain);
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const wallet = viewer.key.startsWith("wallet:")
    ? viewer.key.slice(7)
    : (await getProfileByOwner(viewer.key))?.wallet;
  return json({ ...chain, deposits: await depositsForWallet(wallet) });
}
