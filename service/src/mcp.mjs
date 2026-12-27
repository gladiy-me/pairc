#!/usr/bin/env node
/**
 * Pairc MCP server (stdio).
 * A user's assistant calls these tools; the Pairc app keeps profiles and runs negotiation.
 *
 *   PAIRC_API_URL=http://127.0.0.1:3000 node src/mcp.mjs
 */
const API = (process.env.PAIRC_API_URL || "http://127.0.0.1:3000").replace(/\/$/, "");

const tools = [
  {
    name: "pairc_get_profile",
    description: "Read the current Pairc profile and matcher mode.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pairc_save_profile",
    description: "Save what the human offers and seeks, then run agent-to-agent matching.",
    inputSchema: {
      type: "object",
      properties: {
        displayName: { type: "string" },
        role: { type: "string" },
        offer: { type: "string" },
        seek: { type: "string" },
        contact: { type: "string" },
        locale: { type: "string", enum: ["ru", "en"] },
      },
      required: ["displayName", "offer", "seek"],
    },
  },
  {
    name: "pairc_list_inbox",
    description: "List proposed intros. Contact data is included only after both sides accepted.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "pairc_respond",
    description: "Accept, decline, or mark a proposed intro as spam.",
    inputSchema: {
      type: "object",
      properties: {
        proposalId: { type: "string" },
        decision: { type: "string", enum: ["accepted", "declined", "spam"] },
      },
      required: ["proposalId", "decision"],
    },
  },
  {
    name: "pairc_post_bounty",
    description: "Post a USDC bounty for an introduction. The brief stays offchain; the app stores a commitment.",
    inputSchema: {
      type: "object",
      properties: {
        brief: { type: "string" },
        amountUsdc: { type: "string" },
      },
      required: ["brief", "amountUsdc"],
    },
  },
];

async function api(path, init) {
  const res = await fetch(`${API}${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function callTool(name, args) {
  if (name === "pairc_get_profile") return api("/api/me");
  if (name === "pairc_save_profile") {
    return api("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(args ?? {}),
    });
  }
  if (name === "pairc_list_inbox") return api("/api/inbox");
  if (name === "pairc_respond") {
    return api("/api/inbox/respond", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(args ?? {}),
    });
  }
  if (name === "pairc_post_bounty") {
    return api("/api/bounties", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(args ?? {}),
    });
  }
  throw new Error(`unknown tool ${name}`);
}

function send(msg) {
  const json = JSON.stringify(msg);
  process.stdout.write(`Content-Length: ${Buffer.byteLength(json, "utf8")}\r\n\r\n${json}`);
}

let buffer = Buffer.alloc(0);
process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  while (true) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) return;
    const header = buffer.slice(0, headerEnd).toString("utf8");
    const match = header.match(/Content-Length:\s*(\d+)/i);
    if (!match) {
      buffer = buffer.slice(headerEnd + 4);
      continue;
    }
    const len = Number(match[1]);
    const start = headerEnd + 4;
    if (buffer.length < start + len) return;
    const body = buffer.slice(start, start + len).toString("utf8");
    buffer = buffer.slice(start + len);
    void handle(JSON.parse(body));
  }
});

async function handle(msg) {
  if (!msg || msg.jsonrpc !== "2.0") return;
  if (msg.method === "initialize") {
    send({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "pairc", version: "0.1.0" },
      },
    });
    return;
  }
  if (msg.method === "notifications/initialized") return;
  if (msg.method === "tools/list") {
    send({ jsonrpc: "2.0", id: msg.id, result: { tools } });
    return;
  }
  if (msg.method === "tools/call") {
    try {
      const result = await callTool(msg.params?.name, msg.params?.arguments ?? {});
      send({
        jsonrpc: "2.0",
        id: msg.id,
        result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] },
      });
    } catch (error) {
      send({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          isError: true,
          content: [{ type: "text", text: error instanceof Error ? error.message : "tool failed" }],
        },
      });
    }
    return;
  }
  if (msg.id !== undefined) {
    send({ jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "method not found" } });
  }
}
