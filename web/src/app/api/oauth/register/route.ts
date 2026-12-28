import { registerClient } from "@/lib/oauth";

export const dynamic = "force-dynamic";

function validRedirect(uri: string): boolean {
  try {
    const url = new URL(uri);
    if (url.protocol === "https:") return url.username === "" && url.password === "";
    return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const redirectUris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.filter((item) => typeof item === "string") : [];
  if (redirectUris.length === 0 || redirectUris.length > 8 || redirectUris.some((uri) => !validRedirect(uri))) {
    return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
  }
  const clientName = typeof body?.client_name === "string" ? body.client_name : "MCP client";
  const clientId = await registerClient(clientName, redirectUris);
  return Response.json(
    {
      client_id: clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201 },
  );
}
