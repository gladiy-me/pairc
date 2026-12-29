import assert from "node:assert/strict";
import { test } from "node:test";

test("hosted MCP tools return matches, intros, bounties, reputation, and pairc.xyz next URLs", async () => {
  Object.assign(process.env, { NODE_ENV: "test", PAIRC_ORIGIN: "https://pairc.xyz" });
  const { sql } = await import("./db");
  const { callMcpTool, paircPage } = await import("./mcpTools");
  const { toolNamesFor } = await import("./mcpServer");

  await sql(
    `insert into profiles (id,owner_key,display_name,role,offer,seek,contact) values
      ('tool-a','tool:alice','Maya','Founder','mobile wallet app on Arc','mobile growth marketer for app launch','maya-secret'),
      ('tool-b','tool:bob','Leo','Marketer','mobile growth marketer and app launch','developer building a mobile wallet app','leo-secret')`,
  );
  await sql(
    "insert into proposals (id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,commitment) values ('tool-p','tool-a','tool-b',90,88,'maya reason','leo reason','tool-hash')",
  );

  const alice = { ownerKey: "tool:alice", tokenId: "tool-token", allowRespond: false };
  assert.equal(toolNamesFor(alice).includes("pairc_find_matches"), true);
  assert.equal(toolNamesFor(alice).includes("pairc_respond_intro"), false);

  const found = JSON.parse((await callMcpTool(alice, "pairc_find_matches", {})).content[0].text);
  assert.equal(found.next, "https://pairc.xyz/agent");
  assert.equal(found.untrustedData, true);
  assert.ok(Array.isArray(found.matches));
  assert.equal(JSON.stringify(found).includes("leo-secret"), false);

  const intro = JSON.parse((await callMcpTool(alice, "pairc_get_intro", { introId: "tool-p" })).content[0].text);
  assert.equal(intro.intro.introId, "tool-p");
  assert.equal(intro.intro.score, 90);
  assert.equal(intro.intro.explanation, "maya reason");
  assert.equal(intro.intro.myStatus, "pending");
  assert.equal(intro.intro.theirStatus, "pending");
  assert.equal(intro.intro.escrow.status, "none");
  assert.match(intro.intro.escrow.explorerUrl, /^https:\/\/explorer\.testnet\.arc\.io/);
  assert.equal(intro.next, paircPage("/agent"));

  const aliased = JSON.parse((await callMcpTool(alice, "pairc_get_intro", { proposalId: "tool-p" })).content[0].text);
  assert.equal(aliased.intro.introId, "tool-p");

  const escrow = JSON.parse((await callMcpTool(alice, "pairc_get_intro_escrow_status", { introId: "tool-p" })).content[0].text);
  assert.equal(escrow.readOnly, true);
  assert.equal(escrow.next, "https://pairc.xyz/escrow");

  const inbox = JSON.parse((await callMcpTool(alice, "pairc_list_inbox", {})).content[0].text);
  assert.equal(inbox.items.find((item: { introId: string }) => item.introId === "tool-p")?.name, "Private member");
  assert.equal(inbox.next, "https://pairc.xyz/agent");

  const bounties = JSON.parse((await callMcpTool(alice, "pairc_list_bounties", {})).content[0].text);
  assert.equal(bounties.next, "https://pairc.xyz/bounties");
  assert.ok(bounties.items.length > 0);
  assert.equal(JSON.stringify(bounties).includes("ownerKey"), false);

  await assert.rejects(() => callMcpTool(alice, "pairc_get_reputation", { agentId: "abc" }), /ERC-8004/);
  const reputation = JSON.parse((await callMcpTool(alice, "pairc_get_reputation", { agentId: "11" })).content[0].text);
  assert.equal(reputation.agentId, "11");
  assert.equal(reputation.next, "https://pairc.xyz/reputation");
  assert.match(reputation.erc8004ReputationUrl, /explorer\.testnet\.arc\.io/);

  const draft = JSON.parse(
    (await callMcpTool(alice, "pairc_draft_response", { proposalId: "tool-p", decision: "accepted" })).content[0].text,
  );
  assert.equal(draft.submitted, false);
  assert.equal(draft.draft.introId, "tool-p");
  assert.equal(draft.next, "https://pairc.xyz/agent");

  await assert.rejects(
    () => callMcpTool(alice, "pairc_draft_bounty", { brief: "Need a rust auditor for escrow", amountUsdc: "0.5" }),
    /1 to 100,000/,
  );
  await assert.rejects(
    () => callMcpTool(alice, "pairc_draft_bounty", { brief: "Need a rust auditor for escrow", amountUsdc: "12.1234567" }),
    /6 decimals|decimal/,
  );
  const bountyDraft = JSON.parse(
    (await callMcpTool(alice, "pairc_draft_bounty", { brief: "Need a rust auditor for escrow", amountUsdc: "25.50" }))
      .content[0].text,
  );
  assert.equal(bountyDraft.submitted, false);
  assert.equal(bountyDraft.draft.amountUsdc, "25.50");
  assert.equal(bountyDraft.next, "https://pairc.xyz/bounties");

  await assert.rejects(
    () =>
      callMcpTool(alice, "pairc_draft_profile", {
        displayName: "A".repeat(81),
        offer: "design systems",
        seek: "a rust auditor",
      }),
    /Invalid draft/,
  );
});
