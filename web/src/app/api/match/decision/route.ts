import { decideSuggestion } from "@/lib/discovery";
import { bad, json, readJson, requireViewer, str } from "@/lib/http";
import { publicOrigin } from "@/lib/publicOrigin";
import { securityEvent, withinLimit } from "@/lib/security";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const origin = request.headers.get("origin");
  if (
    !origin ||
    origin !== publicOrigin(request) ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return bad("Invalid origin", 403);
  const body = await readJson(request);
  const id = str(body.id, 80);
  if (
    !id ||
    (body.action !== "request" && body.action !== "dismiss" && body.action !== "ask" && body.action !== "reply")
  )
    return bad("Unknown action.");
  if (body.action !== "dismiss" && body.confirmed !== true) return bad("Confirm this introduction first.");
  const answer = body.answer;
  if (answer !== undefined && answer !== "yes" && answer !== "no" && answer !== "discuss")
    return bad("Unknown answer.");
  if ((body.action === "request" || body.action === "ask") && !(await withinLimit(viewer.key, "outreach", 30, "day"))) {
    if (await withinLimit(viewer.key, "warn", 1)) await securityEvent(viewer.key, "rate_limited");
    return bad("Daily outreach limit reached. Try again tomorrow.", 429);
  }
  const changed = await decideSuggestion(viewer.key, id, body.action, answer);
  if (changed && body.action === "request") await securityEvent(viewer.key, "contact_shared");
  return changed ? json({ ok: true }) : bad("This suggestion has changed. Check your inbox or search again.", 409);
}
