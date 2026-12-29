import { units } from "@/lib/money";
import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { listBounties, postBounty } from "@/lib/store";
function publicBounty(b: Awaited<ReturnType<typeof listBounties>>[number]) {
  const { id, posterProfile, brief, needCommitment, amountUsdc, status, demo, onchain } = b;
  return {
    id,
    posterProfile,
    brief,
    needCommitment,
    amountUsdc,
    status,
    demo,
    onchain,
    connectorName: "",
    matchSummary: "",
  };
}

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({ items: (await listBounties()).map(publicBounty) });
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const brief = str(body.brief, 800);
  const amountUsdc = typeof body.amountUsdc === "string" ? body.amountUsdc.trim() : "";
  if (!brief || !amountUsdc) return bad("Add who you need and a USDC amount.");
  if (!/^\d+(\.\d{1,6})?$/.test(amountUsdc)) return bad("Enter a USDC amount with up to 6 decimals.");
  try {
    units(amountUsdc, "bounty");
    const bounty = await postBounty(viewer.key, brief, amountUsdc);
    return json({ bounty: publicBounty(bounty) });
  } catch {
    return bad("Unable to publish reward.");
  }
}
