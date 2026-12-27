import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { listBounties, postBounty } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  return json({ items: await listBounties() });
}

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const brief = str(body.brief, 800);
  const amountUsdc = str(body.amountUsdc, 20);
  if (!brief || !amountUsdc) return bad("Add who you need and a USDC amount.");
  if (!/^\d+(\.\d{1,6})?$/.test(amountUsdc)) return bad("Enter a USDC amount with up to 6 decimals.");
  try {
    const bounty = await postBounty(viewer.key, brief, amountUsdc);
    return json({ bounty });
  } catch (error) {
    return bad(error instanceof Error ? error.message : "failed");
  }
}
