import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

function pkce(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

test("oauth return paths stay on the consent URL and reject open redirects", async () => {
  const { authorizeReturnPath, homeWithAuthorizeReturn, safeAuthorizeReturnPath } = await import("./oauthReturn");
  const params = new URLSearchParams({
    client_id: "client",
    redirect_uri: "https://chatgpt.com/callback",
    state: "abc",
  });
  const path = authorizeReturnPath(params);
  assert.equal(path.startsWith("/oauth/authorize?"), true);
  assert.equal(safeAuthorizeReturnPath(path), path);
  assert.equal(
    safeAuthorizeReturnPath("/oauth/authorize?redirect_uri=https://chatgpt.com/callback&state=abc"),
    "/oauth/authorize?redirect_uri=https://chatgpt.com/callback&state=abc",
  );
  assert.equal(safeAuthorizeReturnPath("/oauth/authorize"), "/oauth/authorize");
  assert.equal(safeAuthorizeReturnPath("https://evil.example/oauth/authorize"), null);
  assert.equal(safeAuthorizeReturnPath("//evil.example"), null);
  assert.equal(safeAuthorizeReturnPath("/agent"), null);
  assert.equal(safeAuthorizeReturnPath("/oauth/authorize/../me"), null);
  assert.equal(homeWithAuthorizeReturn(path), `/?returnTo=${encodeURIComponent(path)}`);
});

test("oauth deny, connection list, respond toggle, and revoke", async () => {
  Object.assign(process.env, { NODE_ENV: "test", PAIRC_ORIGIN: "https://pairc.xyz" });
  const { registerClient, issueCode, exchangeCode, listOAuthConnections, lookupOAuthAccess } = await import("./oauth");
  const { POST: authorize } = await import("../app/api/oauth/authorize/route");
  const { GET: listGrants, POST: changeGrant } = await import("../app/api/oauth/grants/route");
  const { readViewer } = await import("./viewer");

  const clientId = await registerClient("ChatGPT", ["https://chatgpt.com/callback"]);
  const challenge = pkce("v".repeat(43));
  const denyForm = new FormData();
  denyForm.set("client_id", clientId);
  denyForm.set("redirect_uri", "https://chatgpt.com/callback");
  denyForm.set("response_type", "code");
  denyForm.set("code_challenge", challenge);
  denyForm.set("code_challenge_method", "S256");
  denyForm.set("state", "deny-state");
  denyForm.set("resource", "https://pairc.xyz/api/mcp");
  denyForm.set("scope", "pairc:read");
  denyForm.set("approve", "no");
  const denied = await authorize(
    new Request("https://pairc.xyz/api/oauth/authorize", {
      method: "POST",
      headers: { origin: "https://pairc.xyz" },
      body: denyForm,
    }),
  );
  assert.equal(denied.status, 303);
  const deniedLocation = new URL(denied.headers.get("location") || "");
  assert.equal(deniedLocation.origin + deniedLocation.pathname, "https://chatgpt.com/callback");
  assert.equal(deniedLocation.searchParams.get("error"), "access_denied");
  assert.equal(deniedLocation.searchParams.get("state"), "deny-state");
  assert.equal(deniedLocation.searchParams.get("code"), null);

  const viewer = await readViewer(new Request("https://pairc.xyz/api/oauth/grants"));
  const code = await issueCode({
    clientId,
    ownerKey: viewer.key,
    redirectUri: "https://chatgpt.com/callback",
    codeChallenge: challenge,
    resource: "https://pairc.xyz/api/mcp",
    allowRespond: false,
  });
  const tokens = await exchangeCode({
    code,
    clientId,
    redirectUri: "https://chatgpt.com/callback",
    verifier: "v".repeat(43),
    resource: "https://pairc.xyz/api/mcp",
  });
  assert.ok(tokens?.access_token);
  const listed = await listGrants(new Request("https://pairc.xyz/api/oauth/grants"));
  assert.equal(listed.status, 200);
  const connections = (await listed.json()).connections as Array<{ id: string; clientName: string; allowRespond: boolean }>;
  assert.equal(connections.length >= 1, true);
  const connection = connections.find((row) => row.clientName === "ChatGPT");
  assert.ok(connection);
  assert.equal(connection?.allowRespond, false);

  const permitted = await changeGrant(
    new Request("https://pairc.xyz/api/oauth/grants", {
      method: "POST",
      headers: { origin: "https://pairc.xyz", "content-type": "application/json" },
      body: JSON.stringify({ action: "permission", id: connection?.id, allowRespond: true }),
    }),
  );
  assert.equal(permitted.status, 200);
  assert.equal((await listOAuthConnections(viewer.key)).find((row) => row.id === connection?.id)?.allowRespond, true);
  assert.equal((await lookupOAuthAccess(tokens!.access_token))?.allowRespond, true);

  const revoked = await changeGrant(
    new Request("https://pairc.xyz/api/oauth/grants", {
      method: "POST",
      headers: { origin: "https://pairc.xyz", "content-type": "application/json" },
      body: JSON.stringify({ action: "revoke", id: connection?.id }),
    }),
  );
  assert.equal(revoked.status, 200);
  assert.equal((await revoked.json()).revoked, true);
  assert.equal(await lookupOAuthAccess(tokens!.access_token), null);
  assert.equal((await listOAuthConnections(viewer.key)).some((row) => row.id === connection?.id), false);
});
