import { allowMatch } from "@/lib/quota";
import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { after } from "next/server";
import { upsertProfile, ownerView } from "@/lib/store";
import { refreshDue } from "@/lib/discovery";
import { parseConditions } from "@/lib/fit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const displayName = str(body.displayName, 80);
  const offer = str(body.offer, 800);
  const seek = str(body.seek, 800);
  if (!displayName || !offer || !seek) return bad("Name, what you offer, and who you need are required.");
  const conditions = "conditions" in body ? parseConditions(body.conditions) : undefined;
  if (conditions === null) return bad("Check your matching preferences.");
  try {
    const saved = await upsertProfile(viewer.key, {
      displayName,
      conditions,
      role: str(body.role, 40) || "Arc builder",
      offer,
      seek,
      contact: str(body.contact, 120),
      wallet: viewer.key.startsWith("wallet:") ? viewer.key.slice(7) : str(body.wallet, 80),
      externalAI: typeof body.externalAI === "boolean" ? body.externalAI : undefined,
      agentId: "agentId" in body ? str(body.agentId, 78) : undefined,
      locale: "en",
    });
    const profile = ownerView(saved);
    if (!(await allowMatch(viewer.key))) {
      return json({
        profile,
        proposalsCreated: 0,
        matchingSkipped: true,
        note: "Profile saved. Matching limit reached. Try again next minute.",
      });
    }
    // The brief is already committed. A provider outage must not turn a save into an error.
    after(async () => {
      await refreshDue(viewer.key);
    });
    return json({ profile, proposalsCreated: 0 });
  } catch (error) {
    return bad(
      error instanceof Error && error.message === "Contact storage is unavailable."
        ? error.message
        : "Profile could not be saved.",
    );
  }
}
