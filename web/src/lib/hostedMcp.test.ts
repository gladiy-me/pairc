import assert from "node:assert/strict";
import { test } from "node:test";

test("hosted MCP tokens authenticate, scope, gate intro replies, and rate limit", async () => {
  Object.assign(process.env, { NODE_ENV: "test", PAIRC_MCP_RATE_LIMIT: "3" });
  const { sql } = await import("./db");
  const {
    createAgentToken,
    listMcpCalls,
    logMcpCall,
    lookupAgentToken,
    allowMcpCall,
    revokeAgentToken,
    setAgentTokenRespond,
  } = await import("./agentTokens");
  const { principalFromBearer } = await import("./mcpAuth");
  const { callMcpTool } = await import("./mcpTools");
  const { handleMcpRequest } = await import("./mcpHttp");
  const { toolNamesFor } = await import("./mcpServer");

  await sql(
    "insert into profiles (id,owner_key,display_name,role,offer,seek,contact) values ('mcp-a','mcp:alice','Alice','Founder','design systems','a rust auditor','alice-secret'),('mcp-b','mcp:bob','Bob','Auditor','audits','founders','bob-secret')",
  );
  await sql(
    "insert into proposals (id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,commitment) values ('mcp-p','mcp-a','mcp-b',90,90,'alice reason','bob reason','hash')",
  );

  const alice = await createAgentToken("mcp:alice", "Alice agent", false);
  const bob = await createAgentToken("mcp:bob", "Bob agent", false);
  assert.match(alice.token, /^pairc_/);
  assert.equal(await principalFromBearer(undefined), null);
  assert.equal(await principalFromBearer("pairc_not-a-real-token-value-000000000000"), null);
  assert.equal((await principalFromBearer(alice.token))?.ownerKey, "mcp:alice");

  const stored = await sql<{ digest: string }>("select digest from agent_tokens where id=$1", [alice.id]);
  assert.equal(stored[0]?.digest.length, 64);
  assert.equal(stored[0]?.digest.includes(alice.token), false);

  const missing = await handleMcpRequest(
    new Request("http://127.0.0.1/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } } }),
    }),
  );
  assert.equal(missing.status, 401);
  const missingChallenge = missing.headers.get("www-authenticate") || "";
  assert.match(missingChallenge, /resource_metadata="http:\/\/127\.0\.0\.1\/\.well-known\/oauth-protected-resource\/api\/mcp"/);
  assert.match(missingChallenge, /error_description="No authorization provided"/);
  assert.equal((await missing.json()).error_description, "No authorization provided");

  const wrong = await handleMcpRequest(
    new Request("http://127.0.0.1/api/mcp", {
      method: "POST",
      headers: {
        authorization: "Bearer pairc_wrongwrongwrongwrongwrongwrongwrongwrongwron",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }),
  );
  assert.equal(wrong.status, 401);
  assert.match(wrong.headers.get("www-authenticate") || "", /error="invalid_token"/);
  assert.match(wrong.headers.get("www-authenticate") || "", /error_description="Invalid or revoked token"/);
  assert.equal((await wrong.json()).error_description, "Invalid or revoked token");

  const aliceProfile = JSON.parse((await callMcpTool({ ownerKey: "mcp:alice", tokenId: alice.id, allowRespond: false }, "pairc_get_profile", {})).content[0].text);
  const bobProfile = JSON.parse((await callMcpTool({ ownerKey: "mcp:bob", tokenId: bob.id, allowRespond: false }, "pairc_get_profile", {})).content[0].text);
  assert.equal(aliceProfile.untrustedData, true);
  assert.equal(aliceProfile.profile.displayName, "Alice");
  assert.equal(bobProfile.profile.displayName, "Bob");
  assert.equal(JSON.stringify(aliceProfile).includes("alice-secret"), false);
  assert.equal(JSON.stringify(aliceProfile).includes("Bob"), false);

  const aliceInbox = JSON.parse((await callMcpTool({ ownerKey: "mcp:alice", tokenId: alice.id, allowRespond: false }, "pairc_list_inbox", {})).content[0].text);
  const bobInbox = JSON.parse((await callMcpTool({ ownerKey: "mcp:bob", tokenId: bob.id, allowRespond: false }, "pairc_list_inbox", {})).content[0].text);
  assert.equal(aliceInbox.items.find((item: { id: string }) => item.id === "mcp-p")?.name, "Private member");
  assert.equal(bobInbox.items.find((item: { id: string }) => item.id === "mcp-p")?.name, "Private member");
  assert.equal(aliceInbox.items.some((item: { name: string }) => item.name === "Alice"), false);
  assert.equal(JSON.stringify(aliceInbox).includes("bob-secret"), false);

  const listed = await handleMcpRequest(
    new Request("http://127.0.0.1/api/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${bob.token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list", params: {} }),
    }),
  );
  assert.equal(listed.status, 200);
  const listedText = await listed.text();
  assert.match(listedText, /pairc_get_profile/);
  assert.match(listedText, /pairc_list_inbox/);
  assert.match(listedText, /pairc_find_matches/);
  assert.match(listedText, /pairc_get_intro/);
  assert.match(listedText, /pairc_get_intro_escrow_status/);
  assert.match(listedText, /pairc_list_bounties/);
  assert.match(listedText, /pairc_get_reputation/);
  assert.match(listedText, /readOnlyHint/);
  assert.doesNotMatch(listedText, /pairc_respond_intro/);

  assert.deepEqual(toolNamesFor({ ownerKey: "mcp:alice", tokenId: alice.id, allowRespond: false }).includes("pairc_respond_intro"), false);
  await assert.rejects(
    () => callMcpTool({ ownerKey: "mcp:alice", tokenId: alice.id, allowRespond: false }, "pairc_respond_intro", { introId: "mcp-p", answer: "yes" }),
    /cannot answer intros/,
  );
  assert.equal(await setAgentTokenRespond("mcp:alice", alice.id, true), true);
  const allowed = await lookupAgentToken(alice.token);
  assert.equal(allowed?.allowRespond, true);
  assert.equal(toolNamesFor({ ownerKey: "mcp:alice", tokenId: alice.id, allowRespond: true }).includes("pairc_respond_intro"), true);
  const answered = JSON.parse(
    (await callMcpTool({ ownerKey: "mcp:alice", tokenId: alice.id, allowRespond: true }, "pairc_respond_intro", { introId: "mcp-p", answer: "no" })).content[0].text,
  );
  assert.equal(answered.submitted, true);
  assert.equal(answered.answer, "no");

  await logMcpCall(alice.id, "mcp:alice", "pairc_get_profile", true);
  const calls = await listMcpCalls("mcp:alice");
  assert.equal(calls[0]?.tool, "pairc_get_profile");
  assert.equal((await listMcpCalls("mcp:bob")).length, 0);

  assert.equal(await revokeAgentToken("mcp:alice", alice.id), true);
  assert.equal(await principalFromBearer(alice.token), null);
  const revoked = await handleMcpRequest(
    new Request("http://127.0.0.1/api/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${alice.token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    }),
  );
  assert.equal(revoked.status, 401);
  assert.match(revoked.headers.get("www-authenticate") || "", /error="invalid_token"/);
  assert.equal((await revoked.json()).error_description, "Invalid or revoked token");

  const limited = await createAgentToken("mcp:bob", "Rate", false);
  assert.equal(await allowMcpCall(limited.id), true);
  assert.equal(await allowMcpCall(limited.id), true);
  assert.equal(await allowMcpCall(limited.id), true);
  assert.equal(await allowMcpCall(limited.id), false);

  const rateReq = () =>
    handleMcpRequest(
      new Request("http://127.0.0.1/api/mcp", {
        method: "POST",
        headers: {
          authorization: `Bearer ${limited.token}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list", params: {} }),
      }),
    );
  // The three allowMcpCall hits above already filled this minute for limited.id.
  const blocked = await rateReq();
  assert.equal(blocked.status, 429);
});
