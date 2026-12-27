import { randomUUID } from "node:crypto";
import { requireViewer, json, bad } from "@/lib/http";
import { sql } from "@/lib/db";
import { circleConfigured, createAgentWallet } from "@/lib/circleWallets";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  if (
    viewer.simulated ||
    request.headers.get("origin") !== new URL(process.env.PAIRC_ORIGIN || request.url).origin ||
    request.headers.get("content-type") !== "application/json" ||
    (await request.json().catch(() => null))?.consent !== true
  )
    return bad("Sign in and confirm wallet creation.", 403);
  if (!circleConfigured() || !process.env.CIRCLE_WALLET_SET_ID?.trim())
    return bad("Circle provisioning is disabled.", 503);
  const [profile] = await sql<{ circle_request_id: string; circle_address: string; circle_wallet_id: string }>(
    "update profiles set circle_request_id=coalesce(circle_request_id,$2) where owner_key=$1 returning circle_request_id,circle_address,circle_wallet_id",
    [viewer.key, randomUUID()],
  );
  if (!profile) return bad("Save your profile first.");
  if (profile.circle_address) return json({ address: profile.circle_address });
  if (profile.circle_wallet_id) return bad("Existing wallet needs reconciliation. Contact support.", 409);
  const id = profile.circle_request_id;
  const result = await createAgentWallet(id, "Pairc agent", "", id);
  if (result.mode !== "circle") return bad("Circle has not confirmed wallet creation. Retry with this profile.", 502);
  await sql("update profiles set circle_address=$2,circle_wallet_id=$3 where owner_key=$1 and circle_request_id=$4", [
    viewer.key,
    result.address,
    result.walletId,
    id,
  ]);
  return json({ address: result.address });
}
