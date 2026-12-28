import { isTxHash } from "@/lib/chain";
import { allowSyncTx } from "@/lib/chainIndex";
import { syncTransaction } from "@/lib/chainSync";
import { bad, json, readJson, requireViewer, str } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (!(await allowSyncTx(viewer.key))) {
    return bad("Too many sync requests. Wait a minute and try again.", 429);
  }
  const body = await readJson(request);
  const hash = str(body.hash, 80);
  if (!isTxHash(hash)) return bad("Enter a transaction hash.");
  try {
    const result = await syncTransaction(hash);
    return json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "sync failed";
    const status = message.includes("not on Arc") ? 404 : 400;
    return bad(message, status);
  }
}
