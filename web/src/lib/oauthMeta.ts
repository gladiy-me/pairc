import { mcpResourceUrl, publicOrigin } from "./publicOrigin";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Cache-Control": "max-age=3600",
  "Content-Type": "application/json",
};

export function oauthCors(): Response {
  return new Response(null, { status: 204, headers: cors });
}

export function protectedResourceMetadata(request: Request): Response {
  const origin = publicOrigin(request);
  return Response.json(
    {
      resource: mcpResourceUrl(request),
      authorization_servers: [origin],
      bearer_methods_supported: ["header"],
      scopes_supported: ["pairc:read", "pairc:respond"],
    },
    { headers: cors },
  );
}

export function authorizationServerMetadata(request: Request): Response {
  const origin = publicOrigin(request);
  return Response.json(
    {
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/api/oauth/token`,
      registration_endpoint: `${origin}/api/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      authorization_response_iss_parameter_supported: true,
      scopes_supported: ["pairc:read", "pairc:respond", "offline_access"],
    },
    { headers: cors },
  );
}
