import { json } from "@/lib/http";
import { syncConfirmedRange } from "@/lib/chainSync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function cronSecret(): string {
  return process.env.CRON_SECRET?.trim() ?? "";
}

function authorized(request: Request, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

async function run(request: Request) {
  const secret = cronSecret();
  if (!secret) {
    return json({ error: "cron disabled" }, 404);
  }
  if (!authorized(request, secret)) {
    return json({ error: "unauthorized" }, 401);
  }
  try {
    const result = await syncConfirmedRange();
    return json({ ok: true, ...result });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "sync failed" }, 500);
  }
}

export async function GET(request: Request) {
  return run(request);
}

export async function POST(request: Request) {
  return run(request);
}
