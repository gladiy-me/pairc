import { chainSnapshot } from "@/lib/deployments";
import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  return json(chainSnapshot());
}
