import { type Hash } from "viem";
import { signedWallet, verifyArc, bindRegistration } from "@/lib/arcRegistration";
import { isTxHash } from "@/lib/chain";
import { membership } from "@/lib/genesis";
import { bad, json, requireViewer, readJson } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const viewer = await requireViewer(request);
    if (viewer instanceof Response) return viewer;
    const wallet = await signedWallet(request, viewer.key);
    if (!wallet || viewer.simulated) return bad("Sign in with the registering wallet.", 403);
    const body = await readJson(request);
    if (body.link !== true || typeof body.tx !== "string" || !isTxHash(body.tx) || typeof body.profile !== "string")
      return bad("Confirm the registration transaction.");
    const current = await membership(viewer.key);
    if (!current.profile || current.profile !== body.profile) return bad("Check your profile.", 409);
    const proof = await verifyArc(body.tx.toLowerCase() as Hash, wallet);
    if (!proof) return bad("Use a successful Arc registration made and still owned by this wallet.", 422);
    if (!(await bindRegistration(viewer.key, current.profile, proof)))
      return bad("This profile or agent is already linked. Refresh your profile.", 409);
    return json(proof);
  } catch {
    return bad("Arc confirmation unavailable. Retry with the same hash.", 503);
  }
}
