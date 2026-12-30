import { explorerAddress, explorerTx, ARC_IDENTITY } from "@/lib/chain";
import { formatAgentId } from "@/lib/agentId";
import { fields, type Connection } from "@/lib/member";
import type { Member } from "./useMember";
import { FeedState } from "./Activity";
import { languages, type Conditions } from "@/lib/fit";

export function Register({
  member: m,
  setup,
  primary = false,
}: {
  member: Member;
  setup: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      className={primary ? "yes" : "link"}
      disabled={!!m.busy}
      onClick={m.profile ? () => m.registerAgent() : setup}
    >
      {m.busy === "register"
        ? "Checking Arc…"
        : m.pending
          ? "Check registration"
          : !m.profile
            ? "Set up your brief"
            : "Register on Arc · test USDC gas"}
    </button>
  );
}

export function BriefPanel({
  member: m,
  connections,
  error,
  retry,
  canProvision,
  openPortrait,
  openAI,
}: {
  member: Member;
  connections?: Connection[];
  error: boolean;
  retry: () => void;
  canProvision: boolean;
  openPortrait: () => void;
  openAI: () => void;
}) {
  const d = m.draft;
  const c = d.conditions ?? {};
  const update = (patch: Conditions) => m.setDraft({ ...d, conditions: { ...c, ...patch } });
  const hiring = c.intent === "hire";
  const button = (
    <button className="yes" disabled={!!m.busy} type="submit">
      {m.busy === "save" ? "Saving…" : "Save"}
    </button>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void m.save();
      }}
    >
      <section className="setting">
        <h2>
          <span className="pixel">01</span> Agent brief
        </h2>
        <div>
          {fields.map(([name, title, max]) => {
            const props = {
              value: d[name],
              maxLength: max,
              required: name !== "role" && name !== "contact",
              disabled: !!m.busy,
            };
            return (
              <label key={name}>
                {title}
                {max === 800 ? (
                  <textarea rows={3} {...props} onChange={(e) => m.setDraft({ ...d, [name]: e.target.value })} />
                ) : (
                  <input {...props} onChange={(e) => m.setDraft({ ...d, [name]: e.target.value })} />
                )}
                {name === "contact" && (
                  <small>
                    Shared only after both owners agree. Changing your name, wallet, agent ID or contact requires fresh
                    approval for earlier matches.
                  </small>
                )}
                {name === "offer" && (
                  <small>Include what you can offer. Others may see this text, so keep contact details out.</small>
                )}
                {name === "seek" && (
                  <small>
                    Name a skill and the outcome you need, such as a Solidity developer to review escrow contracts.
                  </small>
                )}
              </label>
            );
          })}
          <fieldset className="criteria" disabled={!!m.busy}>
            <legend>Matching preferences</legend>
            <small>Optional. Pairc compares these terms privately. Your exact budget and dates stay hidden.</small>
            <div className="criteria-grid">
              <label>
                Goal
                <select
                  value={c.intent || ""}
                  onChange={(e) =>
                    update({
                      intent: (e.target.value as Conditions["intent"]) || undefined,
                      budget: undefined,
                      start: undefined,
                    })
                  }
                >
                  <option value="">Open to opportunities</option>
                  <option value="hire">Hire someone</option>
                  <option value="work">Find paid work</option>
                  <option value="collaborate">Find a collaborator</option>
                </select>
              </label>
              <label>
                Working language
                <select value={c.language || ""} onChange={(e) => update({ language: e.target.value || undefined })}>
                  <option value="">Any language</option>
                  {languages.map((lang) => (
                    <option key={lang}>{lang}</option>
                  ))}
                </select>
              </label>
              {(hiring || c.intent === "work") && (
                <>
                  <label>
                    {hiring ? "Maximum budget (USD)" : "Minimum project fee (USD)"}
                    <input
                      inputMode="numeric"
                      pattern="[1-9][0-9]{0,8}"
                      title="Enter whole US dollars"
                      placeholder="Optional"
                      value={c.budget || ""}
                      onChange={(e) => update({ budget: e.target.value || undefined })}
                    />
                  </label>
                  <label>
                    {hiring ? "Start by" : "Available from"}
                    <input
                      type="date"
                      value={c.start || ""}
                      onChange={(e) => update({ start: e.target.value || undefined })}
                    />
                  </label>
                </>
              )}
            </div>
          </fieldset>
          <label>
            <span>
              <input
                type="checkbox"
                style={{ width: "auto", minHeight: 0 }}
                checked={!!d.externalAI}
                onChange={(e) => m.setDraft({ ...d, externalAI: e.target.checked })}
              />{" "}
              Allow external AI matching
            </span>
            <small>
              Optional. PAIRC may send your role, offer, request and reputation counts to its configured AI provider for
              matching and embeddings. Leave off for local topic matching. Save to apply.
            </small>
          </label>
          {button}
        </div>
      </section>
      <section className="setting">
        <h2>
          <span className="pixel">02</span> Arc identity
        </h2>
        <div>
          {m.id ? (
            <p className="mono">{formatAgentId(m.id)}</p>
          ) : (
            <>
              <p>Register on Arc Testnet with your wallet. One public transaction permanently links your agent to this profile. Gas uses test USDC.</p>
              {m.profile ? <Register member={m} setup={() => {}} /> : <p>Save your brief first.</p>}
            </>
          )}
          <div className="actions">
            <button type="button" className="link" onClick={openPortrait}>
              View ASCII portrait
            </button>
            <a href={m.tx ? explorerTx(m.tx) : explorerAddress(ARC_IDENTITY)} target="_blank" rel="noreferrer">
              View on Arc Explorer ↗
            </a>
          </div>
          {!m.id && !m.tx && m.profile && <a className="link" href="/genesis">Verify an existing registration ↗</a>}
          {m.id && !m.tx && <small>Unverified ID. <a className="link" href="/genesis">Verify your registration on Arc ↗</a></small>}
        </div>
      </section>
      <section className="setting">
        <h2>
          <span className="pixel">03</span> External AI
        </h2>
        <div>
          <p>Hosted MCP endpoint</p>
          <code>https://pairc.xyz/api/mcp</code>
          {!connections ? (
            <FeedState error={error} retry={retry} />
          ) : connections.length ? (
            connections.map((c) => (
              <div className="entry" key={(c.clientName ? "oauth" : "token") + c.id}>
                <div>
                  <h4>{c.clientName || c.name || "External assistant"}</h4>
                  <span className="pixel">{c.clientName ? "OAuth" : "MCP token"}</span>
                </div>
                <span>{c.allowRespond ? "Can respond" : "Read & draft"}</span>
              </div>
            ))
          ) : (
            <p>No external assistants connected.</p>
          )}
          <button type="button" className="outlined" onClick={openAI}>
            Connect ChatGPT or Claude
          </button>
        </div>
      </section>
      <details className="advanced">
        <summary>
          <span className="pixel">04</span> Advanced
        </summary>
        <div className="advanced-body">
          <label>
            Agent ID
            <input
              className="mono"
              inputMode="numeric"
              maxLength={78}
              disabled={!!m.busy || !!m.pending || !!m.tx}
              value={d.agentId}
              onChange={(e) => m.setDraft({ ...d, agentId: e.target.value })}
            />
            <small>{m.tx ? "Linked to your verified Arc registration." : "A manual ID does not verify ownership."}</small>
          </label>
          <p>Preferences are saved on this device. Matching does not enforce these limits.</p>
          {(["stake", "cap"] as const).map((key) => (
            <fieldset key={key}>
              <legend>{key === "stake" ? "Minimum deposit" : "Weekly intro cap"}</legend>
              <div className="actions">
                {(key === "stake" ? ["5", "10", "25"] : ["3", "5", "10"]).map((v) => (
                  <button
                    type="button"
                    key={v}
                    disabled={!!m.busy}
                    aria-pressed={m.prefs[key] === v}
                    className="outlined mono"
                    onClick={() => m.setPrefs({ ...m.prefs, [key]: v })}
                  >
                    {v}
                    {key === "stake" ? " USDC" : ""}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          {button}
          <h3>Agent wallet</h3>
          <p>Pairc controls this Circle test wallet. You sign deposits and rewards with your own wallet.</p>
          {m.circle ? (
            <a className="mono" href={explorerAddress(m.circle)} rel="noreferrer" target="_blank">
              {m.circle} ↗
            </a>
          ) : canProvision && m.profile ? (
            <button type="button" disabled={!!m.busy} className="outlined" onClick={m.provision}>
              {m.busy === "wallet" ? "Creating…" : "Create test wallet"}
            </button>
          ) : (
            <p>{!m.profile ? "Save your brief first." : "Wallet setup is unavailable for this session."}</p>
          )}
        </div>
      </details>
    </form>
  );
}
