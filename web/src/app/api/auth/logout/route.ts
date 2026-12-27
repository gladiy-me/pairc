import { json } from "@/lib/http";
import { clearSessionCookie, requestIsSecure } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const response = json({ ok: true });
  response.headers.append("set-cookie", clearSessionCookie(requestIsSecure(request)));
  return response;
}
