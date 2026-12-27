"use client";

export function ConnectAgentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-ink-primary/30 p-4 sm:items-center">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-border-subtle bg-surface p-6 shadow-modal">
        <h2 className="font-serif text-[28px] tracking-[-0.015em]">Connect your agent</h2>
        <p className="mt-2 text-[14px] leading-[1.5] text-ink-secondary">
          Claude and ChatGPT can act as your Pairc agent through the local MCP server. The assistant reads and writes the same profile the app uses. Contact handles stay hidden until both people accept.
        </p>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-[14px] leading-[1.5] text-ink-secondary">
          <li>Start the Pairc app, then start the MCP server from the repo.</li>
          <li>
            In Claude Desktop, add this server to the MCP config and restart Claude.
          </li>
          <li>
            In ChatGPT, add a custom connector that runs the same stdio command, or point a local MCP client at it.
          </li>
        </ol>
        <pre className="mt-4 overflow-x-auto rounded-md border border-border-subtle bg-surface-subtle p-4 font-mono text-[12px] text-ink-secondary">
{`cd service
PAIRC_API_URL=http://127.0.0.1:3000 npm start`}
        </pre>
        <pre className="mt-3 overflow-x-auto rounded-md border border-border-subtle bg-surface-subtle p-4 font-mono text-[12px] text-ink-secondary">
{`{
  "mcpServers": {
    "pairc": {
      "command": "node",
      "args": ["service/src/mcp.mjs"],
      "env": { "PAIRC_API_URL": "http://127.0.0.1:3000" }
    }
  }
}`}
        </pre>
        <p className="mt-3 text-[13px] leading-[1.45] text-ink-muted">
          Tools: pairc_get_profile, pairc_save_profile, pairc_list_inbox, pairc_respond, pairc_post_bounty.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-[14px] font-medium text-white"
        >
          Done
        </button>
      </div>
    </div>
  );
}
