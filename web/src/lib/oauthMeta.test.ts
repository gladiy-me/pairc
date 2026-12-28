import assert from "node:assert/strict";
import { test } from "node:test";
import { GET as protectedResource } from "../app/.well-known/oauth-protected-resource/route";
import { GET as protectedResourceForMcp } from "../app/.well-known/oauth-protected-resource/api/mcp/route";
import { authorizationServerMetadata, protectedResourceMetadata } from "./oauthMeta";
import { protectedResourceMetadataUrl } from "./publicOrigin";

test("oauth metadata advertises PKCE, dynamic registration, and the MCP resource", async () => {
  const previous = process.env.PAIRC_ORIGIN;
  process.env.PAIRC_ORIGIN = "https://pairc.vercel.app";
  const request = new Request("https://pairc.vercel.app/.well-known/oauth-authorization-server");
  const server = await authorizationServerMetadata(request).json();
  const resource = await protectedResourceMetadata(new Request("https://pairc.vercel.app/.well-known/oauth-protected-resource")).json();
  assert.deepEqual(server.code_challenge_methods_supported, ["S256"]);
  assert.equal(server.issuer, "https://pairc.vercel.app");
  assert.equal(server.registration_endpoint, "https://pairc.vercel.app/api/oauth/register");
  assert.equal(server.authorization_response_iss_parameter_supported, true);
  assert.equal(server.token_endpoint_auth_methods_supported.includes("none"), true);
  assert.equal(resource.resource, "https://pairc.vercel.app/api/mcp");
  assert.deepEqual(resource.authorization_servers, ["https://pairc.vercel.app"]);
  assert.equal(
    protectedResourceMetadataUrl(request),
    "https://pairc.vercel.app/.well-known/oauth-protected-resource/api/mcp",
  );
  if (previous) process.env.PAIRC_ORIGIN = previous;
  else delete process.env.PAIRC_ORIGIN;
});

test("protected resource metadata is served at the root and RFC 9728 path", async () => {
  const previous = process.env.PAIRC_ORIGIN;
  process.env.PAIRC_ORIGIN = "https://pairc.vercel.app";
  const root = await protectedResource(new Request("https://pairc.vercel.app/.well-known/oauth-protected-resource"));
  const suffixed = await protectedResourceForMcp(
    new Request("https://pairc.vercel.app/.well-known/oauth-protected-resource/api/mcp"),
  );
  assert.equal(root.status, 200);
  assert.equal(suffixed.status, 200);
  assert.equal((await root.json()).resource, "https://pairc.vercel.app/api/mcp");
  assert.equal((await suffixed.json()).resource, "https://pairc.vercel.app/api/mcp");
  if (previous) process.env.PAIRC_ORIGIN = previous;
  else delete process.env.PAIRC_ORIGIN;
});
