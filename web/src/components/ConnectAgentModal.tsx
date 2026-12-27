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
      <div className="space-y-4 p-6 text-sm">
        <h2 className="font-serif text-3xl">Connect your agent</h2>
        <p>
          Allow one MCP client to read your profile text and inbox summaries for 24 hours. Contacts and wallet keys stay
          private. The assistant can draft changes locally. You review and submit them in Pairc.
        </p>
        <p>
          In your local stdio client, run node with the absolute path to service/src/mcp.mjs. Set PAIRC_API_URL to the
          Pairc origin and PAIRC_AGENT_TOKEN to the secret below.
        </p>
        <button className="rounded-full bg-brand px-4 py-3 text-white" disabled={busy} onClick={() => change("grant")}>
          Issue or replace read key
        </button>
        <p role="status">{message}</p>
        {token && (
          <input
            className="w-full border p-2"
            aria-label="Read key"
            readOnly
            value={token}
            onFocus={(e) => e.target.select()}
          />
        )}
        <div className="flex justify-between">
          <button disabled={busy} onClick={() => change("revoke")}>
            Revoke access
          </button>
          <button onClick={close}>Close</button>
        </div>
      </div>
    </Modal>
  );
}
