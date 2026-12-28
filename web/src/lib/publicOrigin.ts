/** Public origin for hosted MCP and OAuth metadata. PAIRC_ORIGIN wins when set. */
export function publicOrigin(request: Request): string {
  const configured = process.env.PAIRC_ORIGIN?.trim();
  if (configured) return new URL(configured).origin;
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedHost) return `${forwardedProto || "https"}://${forwardedHost}`;
  return new URL(request.url).origin;
}

export function mcpResourceUrl(request: Request): string {
  return `${publicOrigin(request)}/api/mcp`;
}

/** RFC 9728 metadata URL for the MCP resource at /api/mcp. */
export function protectedResourceMetadataUrl(request: Request): string {
  return `${publicOrigin(request)}/.well-known/oauth-protected-resource/api/mcp`;
}
