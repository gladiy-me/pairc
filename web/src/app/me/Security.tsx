"use client";
import { useState } from "react";
import type { EventKind } from "@/lib/security";
import { api } from "./useMember";

const labels: Record<EventKind, string> = {
  login: "Wallet signed in",
  additional_login: "New sign-in while another session is active",
  logout: "Signed out",
  logout_all: "All wallet sessions ended",
  agent_created: "Agent token created",
  agent_revoked: "Agent token revoked",
  permissions_changed: "Permissions changed",
  contact_changed: "Private contact updated",
  rate_limited: "Request limit reached",
  oauth_connected: "Assistant connected",
  oauth_revoked: "Assistant disconnected",
  contact_shared: "Contact sharing approved",
};
export type SecurityData = { walletSession: boolean; events: { id: string; kind: EventKind; createdAt: string }[] };

export function SecurityNotice({ data, review }: { data?: SecurityData; review: () => void }) {
  const [seen, setSeen] = useState("");
  const warning = data?.events?.find(
    (e) =>
      [
        "additional_login",
        "rate_limited",
        "permissions_changed",
        "agent_created",
        "oauth_connected",
        "contact_changed",
      ].includes(e.kind) && Date.now() - Date.parse(e.createdAt) < 3600000,
  );
  if (!warning || warning.id === seen) return null;
  return (
    <div className="entry" role="status">
      <div>
        <strong>{labels[warning.kind]}</strong>
        <p>If this was unexpected, review your sessions and agent access.</p>
        <button
          className="link"
          onClick={() => {
            setSeen(warning.id);
            review();
          }}
        >
          Review security →
        </button>
      </div>
      <button className="link" aria-label="Dismiss security alert" onClick={() => setSeen(warning.id)}>
        Dismiss
      </button>
    </div>
  );
}
export function SecurityPanel({ data, error }: { data?: SecurityData; error: boolean }) {
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  async function logout() {
    setBusy(true);
    setFailed(false);
    try {
      await api("auth/logout?all=1", {});
      window.location.replace("/me");
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }
  return (
    <details className="advanced security-panel">
      <summary>Security & sessions</summary>
      <div className="advanced-body">
        <h3>Recent activity</h3>
        {error ? (
          <p role="alert">Could not load security activity. Refresh to try again.</p>
        ) : !data ? (
          <p>Checking activity…</p>
        ) : data.events?.length ? (
          data.events.map((e) => (
            <div key={e.id} className="entry">
              <span>{labels[e.kind]}</span>
              <time dateTime={e.createdAt}>
                {new Date(e.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
              </time>
            </div>
          ))
        ) : (
          <p>No recent activity.</p>
        )}
        {data?.walletSession && (
          <>
            <p>Ends your PAIRC wallet sign-ins on every device. Revoke agent connections separately in Brief & AI.</p>
            <button className="outlined" disabled={busy} onClick={logout}>
              Log out all devices
            </button>
          </>
        )}
        {failed && <p role="alert">Could not end sessions. Try again.</p>}
      </div>
    </details>
  );
}
