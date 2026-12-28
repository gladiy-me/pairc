import { readClient, redirectAllowed } from "./oauth";
import { mcpResourceUrl } from "./publicOrigin";

export type AuthorizeQuery = {
  clientId: string;
  redirectUri: string;
  state: string;
  challenge: string;
  resource: string;
  scope: string;
};

export async function readAuthorizeQuery(request: Request, params: URLSearchParams): Promise<AuthorizeQuery | { error: string }> {
  const clientId = params.get("client_id") || "";
  const redirectUri = params.get("redirect_uri") || "";
  const responseType = params.get("response_type") || "";
  const challenge = params.get("code_challenge") || "";
  const method = params.get("code_challenge_method") || "";
  const resource = params.get("resource") || mcpResourceUrl(request);
  const client = clientId ? await readClient(clientId) : null;
  if (!client) return { error: "Unknown client." };
  if (!redirectAllowed(client.redirectUris, redirectUri)) return { error: "Redirect URI is not registered." };
  if (responseType !== "code") return { error: "response_type must be code." };
  if (method !== "S256" || challenge.length < 43) return { error: "PKCE S256 is required." };
  if (resource !== mcpResourceUrl(request)) return { error: "resource does not match this MCP server." };
  return {
    clientId,
    redirectUri,
    state: params.get("state") || "",
    challenge,
    resource,
    scope: params.get("scope") || "pairc:read",
  };
}
