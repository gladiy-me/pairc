import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("stdio accepts JSON lines, drafts locally and has no write tools", () => {
  const messages = [
    ["initialize", { protocolVersion: "2025-06-18" }],
    ["ping", {}],
    ["tools/list", {}],
    ["tools/call", { name: "pairc_draft_response", arguments: { proposalId: "intro", decision: "accepted" } }],
    ["tools/call", { name: "pairc_respond", arguments: { proposalId: "intro", decision: "accepted" } }],
    ["tools/call", { name: "pairc_list_inbox" }],
  ];
  const input =
    messages.map(([method, params], id) => JSON.stringify({ jsonrpc: "2.0", method, params, id })).join("\n") + "\n";
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./src/mcp.mjs", import.meta.url))], {
    input,
    encoding: "utf8",
    env: { ...process.env, PAIRC_AGENT_TOKEN: "" },
  });
  assert.equal(result.status, 0, result.stderr);
  const replies = result.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).result);
  assert.equal(replies[0].protocolVersion, "2025-06-18");
  assert.deepEqual(replies[1], {});
  assert.equal(replies[2].tools.length, 5);
  assert.equal(JSON.parse(replies[3].content[0].text).submitted, false);
  assert.equal(replies[4].isError, true);
  assert.equal(replies[5].isError, true);
});
