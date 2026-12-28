import { exchangeCode, refreshGrant } from "@/lib/oauth";
import { mcpResourceUrl } from "@/lib/publicOrigin";

export const dynamic = "force-dynamic";

async function readForm(request: Request): Promise<URLSearchParams> {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/x-www-form-urlencoded")) {
    return new URLSearchParams(await request.text());
  }
  if (type.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const params = new URLSearchParams();
    if (body) {
      for (const [key, value] of Object.entries(body)) {
        if (typeof value === "string") params.set(key, value);
      }
    }
    return params;
  }
  return new URLSearchParams(await request.text());
}

export async function POST(request: Request) {
  const form = await readForm(request);
  const grantType = form.get("grant_type") || "";
  const clientId = form.get("client_id") || "";
  if (!clientId) return Response.json({ error: "invalid_client" }, { status: 400 });

  if (grantType === "authorization_code") {
    const tokens = await exchangeCode({
      code: form.get("code") || "",
      clientId,
      redirectUri: form.get("redirect_uri") || "",
      verifier: form.get("code_verifier") || "",
      resource: form.get("resource") || mcpResourceUrl(request),
    });
    if (!tokens) return Response.json({ error: "invalid_grant" }, { status: 400 });
    return Response.json(tokens, { headers: { "cache-control": "no-store" } });
  }

  if (grantType === "refresh_token") {
    const tokens = await refreshGrant(form.get("refresh_token") || "", clientId, form.get("resource") || mcpResourceUrl(request));
    if (!tokens) return Response.json({ error: "invalid_grant" }, { status: 400 });
    return Response.json(tokens, { headers: { "cache-control": "no-store" } });
  }

  return Response.json({ error: "unsupported_grant_type" }, { status: 400 });
}
