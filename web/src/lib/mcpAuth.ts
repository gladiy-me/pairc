import type { AuthInfo } from "@modelcontextprotocol/server";
import { lookupAgentToken } from "./agentTokens";
import { lookupOAuthAccess } from "./oauth";
import type { McpPrincipal } from "./mcpTools";

const PERSONAL_TTL_SEC = 60 * 60 * 24 * 365 * 10;

export async function principalFromBearer(
  token: string | undefined,
  resource?: string,
): Promise<(McpPrincipal & { expiresAt: number; clientId: string }) | null> {
  if (!token) return null;
  const personal = await lookupAgentToken(token);
  if (personal) {
    return {
      ownerKey: personal.ownerKey,
      tokenId: personal.id,
      allowRespond: personal.allowRespond,
      expiresAt: Math.floor(Date.now() / 1000) + PERSONAL_TTL_SEC,
      clientId: personal.id,
    };
  }
  const grant = await lookupOAuthAccess(token);
  if (!grant) return null;
  if (resource && grant.resource && grant.resource !== resource) return null;
  return {
    ownerKey: grant.ownerKey,
    tokenId: grant.id,
    allowRespond: grant.allowRespond,
    expiresAt: Math.floor(Date.now() / 1000) + 60 * 60,
    clientId: grant.clientId,
  };
}

export function authInfoFromPrincipal(
  token: string,
  principal: McpPrincipal & { expiresAt: number; clientId: string },
): AuthInfo {
  return {
    token,
    clientId: principal.clientId,
    scopes: principal.allowRespond ? ["pairc:read", "pairc:respond"] : ["pairc:read"],
    expiresAt: principal.expiresAt,
    extra: {
      ownerKey: principal.ownerKey,
      tokenId: principal.tokenId,
      allowRespond: principal.allowRespond,
    },
  };
}

export function principalFromAuth(auth: AuthInfo | undefined): McpPrincipal | null {
  const extra = auth?.extra;
  if (!extra || typeof extra.ownerKey !== "string" || typeof extra.tokenId !== "string") return null;
  return {
    ownerKey: extra.ownerKey,
    tokenId: extra.tokenId,
    allowRespond: extra.allowRespond === true,
  };
}
