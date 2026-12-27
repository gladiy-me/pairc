import { draftFromConversation } from "@/lib/match";
import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import type { Locale } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const body = await readJson(request);
  const message = str(body.message, 1200);
  const locale: Locale = body.locale === "en" ? "en" : "ru";
  if (!message) return bad("message required");
  const draft = draftFromConversation(message, locale);
  const reply =
    locale === "ru"
      ? `Записал. Предлагаешь: ${draft.offer}. Ищешь: ${draft.seek}. Проверь и сохрани профиль — агент начнёт переговоры только если обе стороны, скорее всего, скажут да.`
      : `Saved a draft. You offer: ${draft.offer}. You seek: ${draft.seek}. Review and save the profile — your agent proposes an intro only when both sides would likely say yes.`;
  return json({ reply, draft });
}
