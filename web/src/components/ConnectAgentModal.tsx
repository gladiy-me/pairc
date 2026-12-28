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
  const [mcpUrl, setMcpUrl] = useState("https://pairc.vercel.app/api/mcp");
  const [tokens, setTokens] = useState<TokenRow[]>([]);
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
    setMcpUrl(data.mcpUrl || mcpUrl);
    setTokens(data.tokens || []);
    setCalls(data.calls || []);
  }

  useEffect(() => {
    load().catch(() => setMessage("Sign in to create an agent token."));
    // Load once when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  return (
    <Modal title="Connect your agent" close={close}>
      <div className="space-y-4 p-5 text-sm sm:p-6">
        <h2 className="font-serif text-[28px] leading-tight">Connect your agent</h2>
        <p className="leading-[1.5]">
          Point Claude, Cursor, or another MCP client at the hosted Pairc URL. Create a personal token, paste it once,
          and keep it out of chats and source control. Contacts and wallet keys stay private.
        </p>
        <label className="block">
          <span className="mb-1 block">Hosted MCP URL</span>
          <input
            className="min-h-11 w-full rounded-md border border-border-subtle px-3 font-mono text-[16px]"
            aria-label="Hosted MCP URL"
            readOnly
            value={mcpUrl}
            onFocus={(e) => e.target.select()}
          />
        </label>
        <button
          className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-4"
          type="button"
          onClick={() => copy(mcpUrl)}
        >
          Copy URL
        </button>

        <div className="space-y-2">
          <label className="block">
            <span className="mb-1 block">Token name</span>
            <input
              className="min-h-11 w-full rounded-md border border-border-subtle px-3 text-[16px]"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="flex items-start gap-2 leading-[1.5]">
            <input
              className="mt-1"
              type="checkbox"
              checked={allowRespond}
              onChange={(e) => setAllowRespond(e.target.checked)}
            />
            Allow my agent to answer intros
          </label>
          <p className="leading-[1.5]">
            Off by default. When on, the agent can record yes or no. It cannot sign, pay, deposit, or handle keys.
          </p>
          <button
            className="inline-flex min-h-11 items-center rounded-full bg-brand px-4 text-white"
            disabled={busy}
            onClick={() => post({ action: "create", name, allowRespond })}
          >
            Create token
          </button>
        </div>

        <p role="status">{message}</p>
        {freshToken && (
          <input
            className="min-h-11 w-full rounded-md border border-border-subtle px-3 font-mono text-[16px]"
            aria-label="Agent token"
            readOnly
            value={freshToken}
            onFocus={(e) => e.target.select()}
          />
        )}

        <div className="space-y-3">
          <h3 className="font-medium">Claude Desktop</h3>
          <pre className="overflow-x-auto rounded-md border border-border-subtle p-3 font-mono text-[12px] leading-[1.4]">
            {snippet("desktop", mcpUrl, freshToken)}
          </pre>
          <h3 className="font-medium">Claude Code</h3>
          <pre className="overflow-x-auto rounded-md border border-border-subtle p-3 font-mono text-[12px] leading-[1.4]">
            {snippet("code", mcpUrl, freshToken)}
          </pre>
          <h3 className="font-medium">Cursor</h3>
          <pre className="overflow-x-auto rounded-md border border-border-subtle p-3 font-mono text-[12px] leading-[1.4]">
            {snippet("cursor", mcpUrl, freshToken)}
          </pre>
        </div>

        <div className="space-y-2">
          <h3 className="font-medium">Your tokens</h3>
          {tokens.length === 0 && <p>No personal tokens yet.</p>}
          {tokens.map((token) => (
            <div key={token.id} className="rounded-md border border-border-subtle p-3">
              <p className="font-medium">{token.name}</p>
              <label className="mt-2 flex items-start gap-2 leading-[1.5]">
                <input
                  className="mt-1"
                  type="checkbox"
                  checked={token.allowRespond}
                  disabled={busy}
                  onChange={(e) => post({ action: "permission", id: token.id, allowRespond: e.target.checked })}
                />
                Allow my agent to answer intros
              </label>
              <button
                className="mt-2 inline-flex min-h-11 items-center rounded-full border border-border-strong px-4"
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
          {calls.length === 0 && <p>No hosted MCP calls yet.</p>}
          <ul className="space-y-1">
            {calls.map((call) => (
              <li key={call.id}>
                {call.tool} · {call.ok ? "ok" : "failed"} · {new Date(call.createdAt).toLocaleString()}
              </li>
            ))}
          </ul>
        </div>

        <details className="rounded-md border border-border-subtle p-3">
          <summary className="cursor-pointer">Local stdio server</summary>
          <p className="mt-2 leading-[1.5]">
            The older local server still works with a 24-hour read key. Run service/src/mcp.mjs with PAIRC_API_URL and
            PAIRC_AGENT_TOKEN.
          </p>
          <button
            className="mt-2 inline-flex min-h-11 items-center rounded-full border border-border-strong px-4"
            disabled={busy}
            onClick={() => changeLegacy("grant")}
          >
            Issue or replace read key
          </button>
          {legacyToken && (
            <input
              className="mt-2 min-h-11 w-full rounded-md border border-border-subtle px-3 font-mono text-[16px]"
              aria-label="Read key"
              readOnly
              value={legacyToken}
              onFocus={(e) => e.target.select()}
            />
          )}
          <button
            className="mt-2 inline-flex min-h-11 items-center rounded-full border border-border-strong px-4"
            disabled={busy}
            onClick={() => changeLegacy("revoke")}
          >
            Revoke local key
          </button>
        </details>

        <div className="flex justify-end">
          <button className="inline-flex min-h-11 items-center rounded-full border border-border-strong px-4" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
