import assert from "node:assert/strict";
import { test } from "node:test";
import { authorizationServerMetadata, protectedResourceMetadata } from "./oauthMeta";

test("oauth metadata advertises PKCE, dynamic registration, and the MCP resource", async () => {
  const previous = process.env.PAIRC_ORIGIN;
  process.env.PAIRC_ORIGIN = "https://pairc.xyz";
  const request = new Request("https://pairc.xyz/.well-known/oauth-authorization-server");
  const server = await authorizationServerMetadata(request).json();
  const resource = await protectedResourceMetadata(new Request("https://pairc.xyz/.well-known/oauth-protected-resource")).json();
  assert.deepEqual(server.code_challenge_methods_supported, ["S256"]);
  assert.equal(server.registration_endpoint, "https://pairc.xyz/api/oauth/register");
  assert.equal(server.authorization_response_iss_parameter_supported, true);
  assert.equal(server.token_endpoint_auth_methods_supported.includes("none"), true);
  assert.equal(resource.resource, "https://pairc.xyz/api/mcp");
  assert.deepEqual(resource.authorization_servers, ["https://pairc.xyz"]);
  if (previous) process.env.PAIRC_ORIGIN = previous;
  else delete process.env.PAIRC_ORIGIN;
});
