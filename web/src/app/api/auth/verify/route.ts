import { bad, json, readJson, str } from "@/lib/http";
import { createSessionCookie, requestIsSecure } from "@/lib/session";
import { requestHost, verifySiweLogin } from "@/lib/siwe";
import { sameSite, allowSignin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameSite(request)) return bad("Invalid origin", 403);
  if (!(await allowSignin(request, "verify"))) return bad("Please try again shortly.", 429);
  const body = await readJson(request);
  const message = str(body.message, 4000);
  const signature = typeof body.signature === "string" && body.signature.length <= 16384 ? body.signature.trim() : "";
  if (!message || !signature.startsWith("0x")) return bad("message and signature are required");

  const result = await verifySiweLogin({ message, signature, host: requestHost(request) });
  if ("error" in result) return bad(result.error, 401);

  const response = json({ address: result.address });
  response.headers.append("set-cookie", await createSessionCookie(result.address, requestIsSecure(request)));
  return response;
}
