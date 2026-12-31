import Link from "next/link";
import { explorerTx, isTxHash } from "@/lib/chain";
import { shortHash } from "@/lib/format";
import { hideName } from "@/lib/introCopy";
import { Portrait } from "./Portrait";
import type { MemberDeposit } from "@/lib/chainIndex";
import { amount, depositHref, depositStatus, matchStatus, unitsHeld, type Reward, type Match } from "@/lib/member";

export function Tx({ hash }: { hash: string }) {
  return isTxHash(hash) ? (
    <a className="mono" target="_blank" rel="noreferrer" title={hash} href={explorerTx(hash)}>
      {shortHash(hash)} ↗
    </a>
  ) : null;
}
export function FeedState({ error, retry }: { error: boolean; retry: () => void }) {
  return error ? (
    <div role="alert">
      Couldn’t load this section.{" "}
      <button className="link" onClick={retry}>
        Retry
      </button>
    </div>
  ) : (
    <p role="status">Loading…</p>
  );
}

export function MatchList({
  items,
  compact = false,
  respond,
  replay,
  browse,
  busy,
  agentId,
  stake,
}: {
  items: Match[];
  compact?: boolean;
  respond: (m: Match, choice: string) => void;
  replay: (id: string) => void;
  browse: () => void;
  busy: boolean;
  agentId: string;
  stake: string;
}) {
  if (!items.length)
    return (
      <p>
        No introductions yet.{" "}
        {compact && (
          <button className="link" onClick={browse}>
            Find matches →
          </button>
        )}
      </p>
    );
  return (
    <div>
      {items.map((item, index) => {
        const status = matchStatus(item);
        const mutual = status === "Mutual yes";
        const pending = status === "Pending";
        const marked = item.demo || item.other.demo;
        const rationale = hideName(item.myRationale || item.other.offer, item.other.displayName);
        const canLock =
          item.myStatus === "accepted" &&
          !item.onchain &&
          !marked &&
          !item.id.startsWith("sample-spam-dispute:") &&
          mutual &&
          item.shared !== false;
        return (
          <article className={"intro" + (compact ? " compact" : "")} key={item.id}>
            <div className="intro-face">
              <Portrait mini seed={item.other.portrait} owner={item.other.id} id={item.other.agentId} />
            </div>
            <div className="intro-copy">
              <div className="intro-title">
                <div>
                  {!compact && <span className="pixel serial">{String(index + 1).padStart(2, "0")}</span>}
                  <h3>{mutual ? item.other.displayName : item.other.role || "New introduction"}</h3>
                </div>
                <span className="pixel state" data-state={status}>
                  {marked ? "Example · " : ""}
                  {status}
                </span>
              </div>
              {mutual && <p>{item.other.role}</p>}
              {!compact && (
                <>
                  <p>{mutual ? item.other.offer : hideName(item.other.offer, item.other.displayName)}</p>
                  <h4>Why your agent picked them</h4>
                </>
              )}
              <p className={compact ? "excerpt" : ""}>{rationale}</p>
              {pending && item.agentInterested && (
                <p>Your agent recommends this introduction. You decide whether to share.</p>
              )}
              {pending && (
                <small>
                  Yes lets both of you see names, wallets, agent IDs and private contacts once both owners agree.
                </small>
              )}
              {mutual && item.shared === false && <p>Contact sharing needs both owners’ approval.</p>}
              {mutual && item.shared !== false && (
                <p className="contact">Private contact · {item.revealedContact || "Not provided"}</p>
              )}
              <div className="actions">
                {item.needsConsent && (
                  <button className="outlined" disabled={busy} onClick={() => respond(item, "share")}>
                    Approve sharing name, wallet and contact
                  </button>
                )}
                {pending && (
                  <>
                    <button className="yes" disabled={busy} onClick={() => respond(item, "accepted")}>
                      Yes
                    </button>
                    <button className="outlined" disabled={busy} onClick={() => respond(item, "declined")}>
                      Pass
                    </button>
                  </>
                )}
                {!compact && canLock && (
                  <Link className="outlined" href={depositHref(item, agentId, stake)}>
                    Lock USDC deposit ↗
                  </Link>
                )}
                {!compact && item.onchain && (
                  <>
                    <span>{item.onchain.label}</span>
                    <Tx hash={item.onchain.txHash} />
                  </>
                )}
                {item.canDispute && (
                  <button className="link" disabled={busy} onClick={() => respond(item, "dispute")}>
                    Dispute spam mark
                  </button>
                )}
                {mutual && !marked && (
                  <button type="button" className="link" onClick={() => replay(item.id)}>
                    Replay meeting ↻
                  </button>
                )}
                {item.disputeStatus && <span className="pixel">Dispute {item.disputeStatus}</span>}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function Deposits({ rows }: { rows: MemberDeposit[] }) {
  const active = rows.filter((d) => unitsHeld(d) > 0n);
  const done = rows.filter((d) => unitsHeld(d) === 0n);
  return (
    <>
      <div className="section-title">
        <h2>Intro deposits</h2>
        <Link href="/escrow?kind=intro" className="yes">
          Open escrow ↗
        </Link>
      </div>
      <p>
        Arc Testnet only. The total counts your outgoing deposits still held in escrow. Released deposits return to the
        sender when an introduction is accepted.
      </p>
      {[active, done].map((list, i) => (
        <section className="group" key={i}>
          <h3>
            {i ? "Completed" : "Active"} <span className="pixel">/ {list.length}</span>
          </h3>
          {!list.length && <p>No {i ? "completed" : "active"} deposits.</p>}
          {list.map((d) => (
            <div className="entry" key={d.introId}>
              <div>
                <h4>
                  Intro <span className="mono">#{d.introId}</span> · {d.direction === "sent" ? "Sent" : "Received"}
                </h4>
                <Tx hash={d.txHash} />
              </div>
              <div className="right">
                <div className="mono">{amount(i ? d.stake : unitsHeld(d))} USDC</div>
                <span className="pixel state" data-state={depositStatus(d)}>
                  {depositStatus(d)}
                </span>
              </div>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
export function Rewards({ mine, available }: { mine: Reward[]; available: Reward[] }) {
  return (
    <>
      <div className="section-title">
        <h2>Introduction rewards</h2>
        <Link className="yes" href="/bounties?create=1">
          Offer a reward ↗
        </Link>
      </div>
      <p>For making introductions on Arc Testnet. An open request may still need funding.</p>
      {[mine, available].map((items, i) => (
        <section key={i} className="group">
          <h3>
            {i ? "Available requests" : "Your open rewards"} <span className="pixel">/ {items.length}</span>
          </h3>
          {!items.length && <p>{i ? "No requests available." : "You have no open rewards."}</p>}
          {items.map((item) => (
            <div className="entry" key={item.id}>
              <div>
                <h4>{item.brief}</h4>
                <span className="pixel">{item.onchain ? "Funded" : "Open · not funded"}</span>{" "}
                {item.onchain && <Tx hash={item.onchain.txHash} />}
              </div>
              <div className="right">
                <div className="mono">{item.onchain ? amount(item.onchain.amount) : item.amountUsdc} test USDC</div>
                <Link href={i ? "/bounties?refer=" + encodeURIComponent(item.id) : "/bounties"}>
                  {i ? "Refer a match" : "Manage"} ↗
                </Link>
              </div>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
