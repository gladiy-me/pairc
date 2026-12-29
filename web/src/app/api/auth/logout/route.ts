import { json } from "@/lib/http";
import { sameSite } from "@/lib/security";
import { clearSessionCookie, requestIsSecure, revokeSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameSite(request)) return json({ error: "Invalid origin" }, 403);
  const all = new URL(request.url).searchParams.get("all") === "1";
  if (!(await revokeSession(request, all)) && all) return json({ error: "No active wallet session" }, 401);
  const response = json({ ok: true });
  response.headers.append("set-cookie", clearSessionCookie(requestIsSecure(request)));
  return response;
}
