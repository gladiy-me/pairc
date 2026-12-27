import { json, requireViewer } from "@/lib/http";
import { listReputation } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const rows = await listReputation();
  return json({
    items: rows.map((row) => ({
      ...row,
      profile: { ...row.profile, contact: "", seek: row.profile.demo ? row.profile.seek : "" },
    })),
  });
}
