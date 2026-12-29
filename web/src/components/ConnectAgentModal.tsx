"use client";
import { useEffect, useState } from "react";
import { Modal } from "./Modal";

type TokenRow = {
  id: string;
  name: string;
  allowRespond: boolean;
  createdAt: string;
  lastUsedAt: string | null;
};

type CallRow = {
  id: string;
  tokenId: string;
  tool: string;
  ok: boolean;
  createdAt: string;
};

type ConnectionRow = {
  id: string;
  clientId: string;
  clientName: string;
  allowRespond: boolean;
  refreshExpiresAt: string;
};

export function ConnectAgentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <Access close={onClose} /> : null;
}

function snippet(kind: "desktop" | "code" | "cursor", url: string, token: string) {
  const secret = token || "<token>";
  if (kind === "code") {
    return `claude mcp add --transport http pairc ${url} --header "Authorization: Bearer ${secret}"`;
  }
  return JSON.stringify(
    {
      mcpServers: {
        pairc: {
          url,
          headers: { Authorization: `Bearer ${secret}` },
        },
      },
    },
    null,
    2,
  );
}

function Access({ close }: { close: () => void }) {
  const [mcpUrl, setMcpUrl] = useState("");
  const [tokens, setTokens] = useState<TokenRow[]>([]);
  const [connections, setConnections] = useState<ConnectionRow[]>([]);
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [name, setName] = useState("My agent");
  const [allowRespond, setAllowRespond] = useState(false);
  const [freshToken, setFreshToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [legacyToken, setLegacyToken] = useState("");

  async function load() {
    const res = await fetch("/api/agent/tokens");
    if (!res.ok) throw Error();
    const data = await res.json();
    setMcpUrl(data.mcpUrl || "");
    setTokens(data.tokens || []);
    setCalls(data.calls || []);
    const grants = await fetch("/api/oauth/grants");
    if (grants.ok) {
      const grantData = await grants.json();
      setConnections(grantData.connections || []);
    } else {
      setConnections([]);
    }
  }

  useEffect(() => {
    load().catch(() => setMessage("Sign in to create an agent token."));
  }, []);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/agent/tokens", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (data.token) {
        setFreshToken(data.token);
        setMessage("Copy this token now. Pairc stores only a hash, and the token is shown once.");
      } else if (data.revoked) {
        setFreshToken("");
        setMessage("Token revoked.");
      } else {
        setMessage("Permission updated.");
      }
      await load();
    } catch {
      setMessage("Could not change agent access. Check your sign-in and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function postConnection(body: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/oauth/grants", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      setMessage(data.revoked ? "Connection revoked." : "Permission updated.");
      await load();
    } catch {
      setMessage("Could not change agent access. Check your sign-in and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function changeLegacy(action: string) {
    setBusy(true);
    setLegacyToken("");
    setMessage("");
    try {
      const res = await fetch("/api/agent/access", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      setLegacyToken(data.token || "");
      setMessage(data.revoked ? "Local read key revoked." : "Copy this local read key now. It expires in 24 hours.");
    } catch {
      setMessage("Could not change permissions. Check your sign-in and retry.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
    setMessage("Copied.");
  }

  const chatGptUrl = mcpUrl.startsWith("https://") ? mcpUrl : "";

  return (
    <Modal title="Connect your agent" close={close}>
      <div className="space-y-5 p-5 text-[15px] sm:p-6">
        <div>
          <h2 className="text-[24px] font-medium leading-tight tracking-[-0.03em]">Connect your agent</h2>
          <p className="mt-2 leading-[1.5] text-ink-secondary">
            ChatGPT signs in with OAuth. Claude, Cursor, and other MCP clients can also use a personal token. Contacts and
            wallet keys stay private.
          </p>
        </div>

        <label className="block text-[14px] text-ink-secondary">
          Hosted MCP URL
          <input
            className="mt-2 min-h-12 w-full rounded-2xl bg-surface-subtle px-4 font-mono text-[16px] text-ink-primary"
            aria-label="Hosted MCP URL"
            readOnly
            value={mcpUrl}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <button
          className="inline-flex min-h-12 items-center rounded-full border border-border-strong px-4 text-[15px]"
          type="button"
          onClick={() => copy(mcpUrl)}
        >
          Copy URL
        </button>

        <section className="rounded-[28px] bg-surface-subtle p-4">
          <h3 className="text-[16px] font-medium tracking-[-0.02em]">ChatGPT</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-5 leading-[1.5] text-ink-secondary">
            <li>On ChatGPT web, open Plugins.</li>
            <li>Select the plus button, then Add custom MCP server.</li>
            <li>
              Enter{" "}
              <span className="font-mono text-[13px] text-ink-primary">
                {chatGptUrl || "the public HTTPS MCP URL"}
              </span>{" "}
              and choose OAuth.
            </li>
            <li>Accept the risk warning, create the plugin, then sign in to Pairc when ChatGPT asks.</li>
          </ol>
          <p className="mt-2 text-[13px] leading-[1.5] text-ink-muted">
            OpenAI currently documents custom MCP servers for ChatGPT Business and Enterprise on the web. Developer mode
            is no longer required.
            {mcpUrl && !chatGptUrl ? " ChatGPT needs a public HTTPS URL from the deployed host." : ""}
          </p>
        </section>

        <div className="space-y-3">
          <label className="block text-[14px] text-ink-secondary">
            Token name
            <input
              className="mt-2 min-h-12 w-full rounded-2xl bg-surface px-4 text-[16px] shadow-card"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="flex items-start gap-2 leading-[1.5] text-ink-secondary">
            <input
              className="mt-1"
              type="checkbox"
              checked={allowRespond}
              onChange={(e) => setAllowRespond(e.target.checked)}
            />
            Let my agent decline or flag interest. Only I can approve contact sharing.
          </label>
          <p className="text-[14px] leading-[1.5] text-ink-muted">
            Off by default. When on, the agent can record yes or no. It cannot sign, pay, deposit, or handle keys.
          </p>
          <button
            className="inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-[15px] font-medium text-white"
            disabled={busy}
            onClick={() => post({ action: "create", name, allowRespond })}
          >
            Create token
          </button>
        </div>

        <p role="status" className="text-[14px] text-ink-secondary">
          {message}
        </p>
        {freshToken && (
          <input
            className="min-h-12 w-full rounded-2xl bg-surface-subtle px-4 font-mono text-[16px]"
            aria-label="Agent token"
            readOnly
            value={freshToken}
            onFocus={(e) => e.target.select()}
          />
        )}

        <div className="space-y-3">
          <h3 className="font-medium">Claude Desktop</h3>
          <pre className="overflow-x-auto rounded-2xl bg-surface-subtle p-3 font-mono text-[12px] leading-[1.4]">
            {snippet("desktop", mcpUrl, freshToken)}
          </pre>
          <h3 className="font-medium">Claude Code</h3>
          <pre className="overflow-x-auto rounded-2xl bg-surface-subtle p-3 font-mono text-[12px] leading-[1.4]">
            {snippet("code", mcpUrl, freshToken)}
          </pre>
          <h3 className="font-medium">Cursor</h3>
          <pre className="overflow-x-auto rounded-2xl bg-surface-subtle p-3 font-mono text-[12px] leading-[1.4]">
            {snippet("cursor", mcpUrl, freshToken)}
          </pre>
        </div>

        <div className="space-y-2">
          <h3 className="font-medium">Connected agents</h3>
          {connections.length === 0 && <p className="text-ink-muted">No OAuth connections yet.</p>}
          {connections.map((connection) => (
            <div key={connection.id} className="rounded-[24px] bg-surface p-4 shadow-card">
              <p className="font-medium">{connection.clientName}</p>
              <p className="mt-1 text-[13px] text-ink-muted">OAuth connection</p>
              <label className="mt-2 flex items-start gap-2 leading-[1.5] text-ink-secondary">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={connection.allowRespond}
                  disabled={busy}
                  onChange={(e) =>
                    postConnection({ action: "permission", id: connection.id, allowRespond: e.target.checked })
                  }
                />
                Allow responding to intros
              </label>
              <button
                className="mt-3 inline-flex min-h-12 items-center rounded-full border border-border-strong px-4"
                disabled={busy}
                onClick={() => postConnection({ action: "revoke", id: connection.id })}
              >
                Revoke
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <h3 className="font-medium">Your tokens</h3>
          {tokens.length === 0 && <p className="text-ink-muted">No personal tokens yet.</p>}
          {tokens.map((token) => (
            <div key={token.id} className="rounded-[24px] bg-surface p-4 shadow-card">
              <p className="font-medium">{token.name}</p>
              <label className="mt-2 flex items-start gap-2 leading-[1.5] text-ink-secondary">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={token.allowRespond}
                  disabled={busy}
                  onChange={(e) => post({ action: "permission", id: token.id, allowRespond: e.target.checked })}
                />
                Allow declines and interest only
              </label>
              <button
                className="mt-3 inline-flex min-h-12 items-center rounded-full border border-border-strong px-4"
                disabled={busy}
                onClick={() => post({ action: "revoke", id: token.id })}
              >
                Revoke
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <h3 className="font-medium">Recent agent activity</h3>
          {calls.length === 0 && <p className="text-ink-muted">No hosted MCP calls yet.</p>}
          <ul className="space-y-1 text-[14px] text-ink-secondary">
            {calls.map((call) => (
              <li key={call.id}>
                {call.tool} · {call.ok ? "ok" : "failed"} · {new Date(call.createdAt).toLocaleString()}
              </li>
            ))}
          </ul>
        </div>

        <details className="rounded-[24px] bg-surface-subtle p-4">
          <summary className="cursor-pointer font-medium">Local stdio server</summary>
          <p className="mt-2 leading-[1.5] text-ink-secondary">
            The older local server still works with a 24-hour read key. Run service/src/mcp.mjs with PAIRC_API_URL and
            PAIRC_AGENT_TOKEN.
          </p>
          <button
            className="mt-3 inline-flex min-h-12 items-center rounded-full border border-border-strong px-4"
            disabled={busy}
            onClick={() => changeLegacy("grant")}
          >
            Issue or replace read key
          </button>
          {legacyToken && (
            <input
              className="mt-2 min-h-12 w-full rounded-2xl bg-surface px-4 font-mono text-[16px]"
              aria-label="Read key"
              readOnly
              value={legacyToken}
              onFocus={(e) => e.target.select()}
            />
          )}
          <button
            className="mt-2 inline-flex min-h-12 items-center rounded-full border border-border-strong px-4"
            disabled={busy}
            onClick={() => changeLegacy("revoke")}
          >
            Revoke local key
          </button>
        </details>

        <div className="flex justify-end">
          <button className="inline-flex min-h-12 items-center rounded-full border border-border-strong px-4" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
