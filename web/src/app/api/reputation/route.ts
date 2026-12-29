import { json, requireViewer } from "@/lib/http";
import { listReputation } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const rows = await listReputation();
  return json({
    items: rows.map(({ profile, accepted, declined, spam, expired, uniqueCounterparties, onchain }) => ({
      profileId: profile.publicId,
      accepted,
      declined,
      spam,
      expired,
      uniqueCounterparties,
      profile: {
        id: profile.publicId,
        demo: profile.demo,
        displayName: profile.demo ? profile.displayName : "Member " + profile.publicId?.slice(0, 8),
        role: profile.demo ? profile.role : "PAIRC member",
        offer: profile.demo ? profile.offer : "",
        agentId: profile.demo ? profile.agentId : "",
      },
      onchain: profile.demo || profile.ownerKey === viewer.key ? onchain : null,
    })),
  });
}
