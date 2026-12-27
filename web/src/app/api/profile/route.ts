import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { runMatching, upsertProfile } from "@/lib/store";
import type { Locale } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const displayName = str(body.displayName, 80);
  const offer = str(body.offer, 800);
  const seek = str(body.seek, 800);
  if (!displayName || !offer || !seek) return bad("displayName, offer and seek are required");
  const locale: Locale = body.locale === "en" ? "en" : "ru";
  const profile = await upsertProfile(viewer.key, {
    displayName,
    role: str(body.role, 40) || (locale === "ru" ? "участник Arc" : "Arc builder"),
    offer,
    seek,
    contact: str(body.contact, 120),
    wallet: str(body.wallet, 80),
    agentId: str(body.agentId, 40),
    locale,
  });
  const proposals = await runMatching(viewer.key, locale);
  return json({ profile, proposalsCreated: proposals.length });
}
