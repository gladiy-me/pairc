import { json } from "@/lib/http";
import { issueNonce } from "@/lib/siwe";
import { allowSignin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!(await allowSignin(request, "nonce"))) return json({ error: "Please try again shortly." }, 429);
  const nonce = await issueNonce();
  return json({ nonce, chainId: 5042002 });
}
