"use client";
import { useState } from "react";
import { Modal } from "./Modal";

export function ConnectAgentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <Access close={onClose} /> : null;
}

function Access({ close }: { close: () => void }) {
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(action: string) {
    setBusy(true);
    setToken("");
    setMessage("");
    try {
      const res = await fetch("/api/agent/access", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      setToken(data.token || "");
      setMessage(data.revoked ? "Access revoked." : "Copy this secret now. Keep it out of chats and source control.");
    } catch {
      setMessage("Could not change permissions. Check your sign-in and retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Connect your agent" close={close}>
      <div className="space-y-4 p-5 text-sm sm:p-6">
        <h2 className="text-[24px] font-medium leading-tight tracking-[-0.03em]">Connect your agent</h2>
        <p className="leading-[1.5]">
          Allow one MCP client to read your profile text and inbox summaries for 24 hours. Contacts and wallet keys stay
          private. The assistant can draft changes locally. You review and submit them in Pairc.
        </p>
        <p className="break-words leading-[1.5]">
          In your local stdio client, run node with the absolute path to service/src/mcp.mjs. Set PAIRC_API_URL to the
          Pairc origin and PAIRC_AGENT_TOKEN to the secret below.
        </p>
        <button
          className="inline-flex min-h-12 items-center rounded-full bg-brand px-4 text-white"
          disabled={busy}
          onClick={() => change("grant")}
        >
          Issue or replace read key
        </button>
        <p role="status">{message}</p>
        {token && (
          <input
            className="min-h-12 w-full rounded-md border border-border-subtle px-3 font-mono text-[16px]"
            aria-label="Read key"
            readOnly
            value={token}
            onFocus={(e) => e.target.select()}
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            className="inline-flex min-h-12 items-center rounded-full border border-border-strong px-4"
            disabled={busy}
            onClick={() => change("revoke")}
          >
            Revoke access
          </button>
          <button className="inline-flex min-h-12 items-center rounded-full border border-border-strong px-4" onClick={close}>
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
