import { draftFromConversation } from "@/lib/match";
import { bad, json, readJson, requireViewer, str } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const message = str(body.message, 1200);
  if (!message) return bad("Write a short note about what you build and who you need.");
  const draft = draftFromConversation(message);
  const reply = `Draft ready. Offer: ${draft.offer}. Need: ${draft.seek}. Check it, then save. Your agent proposes an intro only when both sides would say yes.`;
  return json({ reply, draft });
}
