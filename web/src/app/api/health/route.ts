import { ensureSeed } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureSeed();
  return Response.json({ ok: true, product: "pairc" });
}
