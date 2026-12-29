import { pruneSecurity } from "@/lib/security";
import { refreshDue } from "@/lib/discovery";
import { json } from "@/lib/http";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return json({ error: "cron disabled" }, 404);
  if (request.headers.get("authorization") !== "Bearer " + secret) return json({ error: "unauthorized" }, 401);
  await pruneSecurity();
  const model = Boolean(process.env.OPENAI_API_KEY?.trim());
  const deadline = Date.now() + (model ? 8000 : 35000);
  let checked = 0,
    failed = 0;
  do {
    const batch = await refreshDue();
    checked += batch.checked;
    failed += batch.failed;
    if (batch.checked < 2 || batch.failed) break;
  } while (checked < (model ? 12 : 50) && Date.now() < deadline);
  return json({ checked, failed });
}
