import { signedWallet, verifyArc } from "@/lib/arcRegistration";
import { joinGenesis, membership } from "@/lib/genesis";
import { json, readJson, requireViewer } from "@/lib/http";
import { readViewer } from "@/lib/viewer";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const viewer = await readViewer(request);
    const owner = viewer.verified && !viewer.simulated ? viewer.key : null;
    return json(await membership(owner));
  } catch {
    return json({ error: "Genesis is temporarily unavailable." }, 503);
  }
}

export async function POST(request: Request) {
  try {
    const viewer = await requireViewer(request);
    if (viewer instanceof Response) return viewer;
    if (viewer.simulated) return json({ error: "Sign in with a real account." }, 403);
    const body = await readJson(request);
    // Compare the visible profile with the active session, never select an owner from input.
    if (
      body.join !== true ||
      typeof body.profile !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.profile)
    )
      return json({ error: "Confirm your profile before joining." }, 400);
    const wallet = await signedWallet(request, viewer.key);
    if (!wallet) return json({ error: "Sign in with the registering wallet." }, 403);
    const current = await membership(viewer.key);
    if (current.profile !== body.profile) return json({ error: "Profile changed." }, 409);
    if (current.number || !current.remaining) return json(current, current.number ? 200 : 409);
    if (!current.registration || current.registration.tx !== body.tx)
      return json({ error: "Confirm your Arc registration first." }, 409);
    const proof = await verifyArc(current.registration.tx, wallet);
    if (!proof || proof.id !== current.registration.id)
      return json({ error: "Arc ownership could not be verified." }, 422);
    const number = await joinGenesis(viewer.key, body.profile, proof);
    if (number === null) return json({ error: "Check your profile and try again." }, 409);
    const data = await membership(viewer.key);
    return json(data, number === 0 ? 409 : 200);
  } catch {
    return json({ error: "Check your badge before retrying." }, 503);
  }
}
