import { json } from "@/lib/http";
import { issueNonce } from "@/lib/siwe";

export const dynamic = "force-dynamic";

export async function GET() {
  const nonce = await issueNonce();
  return json({ nonce, chainId: 5042002 });
}
