"use client";

import { RegistrationReview } from "@/components/RegistrationReview";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ConnectAgentModal } from "@/components/ConnectAgentModal";
import { Modal } from "@/components/Modal";
import { isAddress, explorerAddress, arcTestnet } from "@/lib/chain";
import type { MemberDeposit } from "@/lib/chainIndex";
import { shortAddress, acceptanceRate } from "@/lib/format";
import { formatAgentId } from "@/lib/agentId";
import { portraitHref } from "@/lib/identity";
import {
  amount,
  heldTotal,
  unitsHeld,
  openReward,
  matchStatus,
  memberMatch,
  agentStatus,
  type Connection,
  type RecordRow,
  type Reward,
  type Me,
  type Match,
} from "@/lib/member";
import { api, useFeed, useInbox, useMember } from "./useMember";
import { LoadingPreview } from "@/components/LoadingPreview";
import { Encounter, Portrait } from "./Portrait";
import { BriefPanel, Register } from "./Brief";
import { MatchList, Rewards, Deposits, Tx, FeedState } from "./Activity";
import type { Discovery } from "@/lib/fit";
import { SecurityPanel, SecurityNotice, type SecurityData } from "./Security";
import { DiscoveryPanel } from "./DiscoveryPanel";
import { GenesisLink } from "@/components/Genesis";
import "./me.css";

const tabs = ["Overview", "Matches", "Escrow", "Rewards", "Brief & AI"] as const;
type Tab = (typeof tabs)[number];
type Chain = { chainId: number; deployed: boolean; deposits: MemberDeposit[] };

function Guest() {
  return (
    <div className="guest">
      <div>
        <span className="pixel">Member workspace</span>
        <h1>
          Your agent, your network<span>.</span>
        </h1>
        <p>Keep introductions, deposits and your private brief together. You decide who gets to meet you.</p>
        <Link className="yes" href="/onboarding">
          Meet your agent ↗
        </Link>
      </div>
      <div className="guest-art">
        <Portrait owner="sample" id="" tx="" large />
        <span className="pixel">Example portrait</span>
      </div>
      <ol>
        {[
          "Your Arc agent & portrait",
          "Matches, escrow & rewards in one place",
          "Private brief & ChatGPT/Claude MCP",
        ].map((item, i) => (
          <li key={item}>
            <span className="pixel">0{i + 1}</span>
            {item}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function MePage() {
  const [session, setSession] = useState<Me | null | "error">();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    function reload() {
      controller.abort();
      setSession(undefined);
      setVersion((v) => v + 1);
    }
    function expire() {
      controller.abort();
      setSession(null);
    }
    window.addEventListener("pairc:session-expired", expire);
    window.addEventListener("pairc:auth", reload);
    fetch("/api/me", { signal: controller.signal, cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return null;
        if (!res.ok) throw Error();
        return (await res.json()) as Me;
      })
      .then((data) => {
        if (!controller.signal.aborted) setSession(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setSession("error");
      });
    return () => {
      controller.abort();
      window.removeEventListener("pairc:session-expired", expire);
      window.removeEventListener("pairc:auth", reload);
    };
  }, [version]);
  return (
    <div className="cabinet">
      {session === undefined ? (
        <LoadingPreview kind="workspace" />
      ) : session === "error" ? (
        <FeedState error retry={() => setVersion((v) => v + 1)} />
      ) : session === null ? (
        <Guest />
      ) : (
        <Workspace key={version} initial={session} />
      )}
    </div>
  );
}

function Workspace({ initial }: { initial: Me }) {
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((v) => v + 1);
  const m = useMember(initial, refresh);
  const [tab, setTab] = useState<Tab>(() =>
    new URLSearchParams(location.search).get("tab") === "matches" ? "Matches" : "Overview",
  );
  const [modal, open] = useState<"connect" | "portrait" | null>(null);
  const nav = useRef<HTMLDivElement>(null);
  const inbox = useInbox(revision, m.profile?.id);
  const security = useFeed<SecurityData>("security", revision + inbox.poll);
  const discovery = useFeed<Discovery>("match", revision + inbox.poll);
  const reviewCount =
    (discovery.data?.suggestions.length ?? 0) + (discovery.data?.checks.filter((q) => !q.answer).length ?? 0);
  const [replay, setReplay] = useState(0);
  const rep = useFeed<{ items: RecordRow[] }>("reputation", revision);
  const rewards = useFeed<{ items: Reward[] }>("bounties", revision);
  const chain = useFeed<Chain>("chain?mine=1", revision);
  const grants = useFeed<{ connections: Connection[] }>("oauth/grants", revision);
  const tokens = useFeed<{ tokens: Connection[] }>("agent/tokens", revision);
  const connections = grants.data && tokens.data ? [...grants.data.connections, ...tokens.data.tokens] : undefined;
  const { matches, meeting, event, setEvent } = inbox;
  const active = matches?.filter(
    (item) => memberMatch(item) && ["Pending", "Waiting", "Mutual yes"].includes(matchStatus(item)),
  );
  const pending = active?.filter((item) => matchStatus(item) === "Pending");
  const own = m.profile?.id;
  const record = rep.data?.items.find((row) => row.profileId === own);
  const outcomes = record?.onchain || record;
  const rate =
    outcomes && outcomes.accepted + outcomes.declined + outcomes.spam > 0
      ? acceptanceRate(outcomes.accepted, outcomes.declined, outcomes.spam) + "%"
      : "—";
  const deposits = chain.data?.chainId === arcTestnet.id ? chain.data.deposits : undefined;
  const locked = deposits ? amount(heldTotal(deposits)) : "—";
  const held = deposits?.filter((d) => d.direction === "sent" && unitsHeld(d) > 0n);
  const available = rewards.data?.items.filter(openReward);
  const mine = available?.filter((r) => r.posterProfile === own);
  const requests = available?.filter((r) => r.posterProfile !== own);
  const owner = own || m.wallet || initial.viewer.name;
  const preview = <Portrait id={m.id} owner={owner} tx={m.tx} event={event} />;
  const status =
    m.busy === "find"
      ? "Checking compatible briefs…"
      : reviewCount && pending?.length === 0 && m.busy !== "save"
        ? "Private matches ready to review"
        : agentStatus(pending?.length, inbox.error, !!m.profile, m.busy === "save");
  const connect = () => open("connect");
  const portrait = () => open("portrait");
  const briefs = () => go("Brief & AI");
  const register = <Register member={m} setup={briefs} />;
  const fallback = (error: boolean) => <FeedState error={error} retry={refresh} />;
  function go(next: Tab, focus = false) {
    setEvent(null);
    setTab(next);
    const button = nav.current?.querySelectorAll("button")[tabs.indexOf(next)];
    if (focus) button?.focus({ preventScroll: true });
    button?.scrollIntoView({ block: "nearest", inline: "nearest" });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function respond(item: Match, choice: string) {
    setEvent(null);
    await m.perform(item.id, async () => {
      try {
        if (choice === "dispute") await api("inbox/dispute", { proposalId: item.id });
        else
          await api("inbox/respond", {
            proposalId: item.id,
            decision: choice,
            confirmShare: choice === "accepted" || choice === "share",
          });
        m.setNote(
          choice === "share"
            ? "Sharing approved."
            : choice === "dispute"
              ? "Dispute submitted."
              : choice === "accepted"
                ? item.theirStatus === "accepted"
                  ? ""
                  : "You said yes."
                : "Introduction passed.",
        );
      } finally {
        refresh();
      }
    });
  }
  const list = (compact = false) =>
    matches ? (
      <MatchList
        items={compact ? matches.slice(0, 3) : matches}
        compact={compact}
        agentId={m.id}
        stake={m.savedPrefs.stake}
        busy={!!m.busy || inbox.refreshing}
        respond={respond}
        browse={() => go("Matches")}
        replay={(id) => {
          setReplay((n) => n + 1);
          setEvent({ kind: "mutual", id });
        }}
      />
    ) : (
      fallback(inbox.error)
    );
  const clear = () => {
    open(null);
    refresh();
  };
  const showRecord = (
    <div className="record">
      <div className="row">
        <h3>Reputation</h3>
        <Link href="/reputation">Details ↗</Link>
      </div>
      {rep.data ? (
        <>
          <p>
            {record?.onchain ? "Onchain" : "Pairc"} acceptance rate · {rate}
          </p>
          <p>
            {outcomes?.accepted ?? 0} accepted · {outcomes?.declined ?? 0} declined · {outcomes?.spam ?? 0} spam marks
          </p>
          {record?.onchain && (
            <p>
              {record.onchain.markerFaults} marker faults · <Tx hash={record.onchain.txHash} />
            </p>
          )}
        </>
      ) : (
        fallback(rep.error)
      )}
    </div>
  );
  return (
    <>
      {m.review && (
        <RegistrationReview
          review={m.review}
          busy={!!m.busy}
          onClose={m.closeReview}
          onContinue={() => m.registerAgent(true)}
        />
      )}
      <div className="member-header">
        <div className="identity">
          <div className="person">
            <button className="portrait" onClick={portrait} aria-label="View full portrait">
              {preview}
            </button>
            <div>
              <h1>{m.profile?.displayName || initial.viewer.name || "Your agent"}</h1>
              <p>
                {m.profile?.role || "Set up your profile"}
                <span className="network pixel">Arc Testnet</span>
              </p>
              <div><GenesisLink key={m.profile?.id || "new"} /></div>
              <div
                role="status"
                className="agent-status"
                data-state={inbox.error ? "offline" : meeting ? "paired" : pending?.length ? "ready" : "idle"}
              >
                {status}
              </div>
              {isAddress(m.wallet) && (
                <a
                  className="mono quiet"
                  href={explorerAddress(m.wallet)}
                  target="_blank"
                  rel="noreferrer"
                  title={m.wallet}
                >
                  {shortAddress(m.wallet)} ↗
                </a>
              )}
              {m.id ? (
                <div className="mono agent-id">
                  {formatAgentId(m.id)}
                  {!m.tx && <> · <Link className="link" href="/genesis">Verify on Arc ↗</Link></>}
                </div>
              ) : <div>{register}</div>}
              <button className="link portrait-link" onClick={portrait}>
                View ASCII portrait ↗
              </button>
            </div>
          </div>
          <div className="metrics">
            <button onClick={() => go("Matches")}>
              <span className="pixel">Active matches</span>
              <strong>{active?.length ?? "—"}</strong>
            </button>
            <button onClick={() => go("Escrow")}>
              <span className="pixel">In escrow (USDC)</span>
              <strong className="mono">{locked}</strong>
            </button>
            <Link href="/reputation" title="Accepted introductions divided by accepted, declined and spam outcomes">
              <span className="pixel">Reputation</span>
              <strong>{rate}</strong>
            </Link>
          </div>
        </div>
        <div className="tabline">
          <div role="tablist" aria-label="Workspace" ref={nav} className="tabs">
            {tabs.map((name, i) => (
              <button
                type="button"
                key={name}
                id={"member-tab-" + i}
                role="tab"
                tabIndex={name === tab ? 0 : -1}
                aria-selected={tab === name}
                aria-controls="member-panel"
                onClick={() => go(name)}
                onKeyDown={(e) => {
                  const target = {
                    ArrowRight: (i + 1) % tabs.length,
                    ArrowLeft: (i + tabs.length - 1) % tabs.length,
                    Home: 0,
                    End: tabs.length - 1,
                  }[e.key];
                  if (target !== undefined) {
                    e.preventDefault();
                    go(tabs[target], true);
                  }
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <button className="sync" aria-label="Refresh workspace" title="Refresh workspace" onClick={refresh}>
            ↻
          </button>
        </div>
        {meeting && (
          <Encounter key={replay} owner={owner} id={m.id} tx={m.tx} match={meeting} close={() => setEvent(null)} />
        )}
        {m.note && !(meeting && m.note === "You said yes.") && (
          <div className="feedback" role="status">
            <span>
              {m.note} {m.pending && <Tx hash={m.pending} />}
            </span>
            <button aria-label="Dismiss message" onClick={() => m.setNote("")}>
              ×
            </button>
          </div>
        )}
      </div>
      <div
        role="tabpanel"
        className="panel"
        tabIndex={0}
        id="member-panel"
        aria-labelledby={"member-tab-" + tabs.indexOf(tab)}
      >
        <SecurityNotice data={security.data} review={briefs} />
        {tab === "Brief & AI" && <SecurityPanel data={security.data} error={security.error} />}
        {tab === "Overview" && (
          <>
            <div className="next-action">
              <div>
                <span className="pixel">Next action</span>
                <h2>
                  {!m.profile
                    ? "Tell your agent who to look for."
                    : m.pending
                      ? "Finish your Arc registration."
                      : !m.id
                        ? "Give your agent an Arc identity."
                        : pending?.length
                          ? `${pending.length} introduction${pending.length === 1 ? " needs" : "s need"} your reply.`
                          : reviewCount
                            ? "Review your private matches."
                            : connections?.length === 0
                              ? "Connect your AI assistant."
                              : !matches || !connections
                                ? "Check your workspace."
                                : "You’re all caught up."}
                </h2>
              </div>
              {!m.profile || m.pending || !m.id ? (
                <Register member={m} setup={briefs} primary />
              ) : pending?.length || reviewCount ? (
                <button className="yes" onClick={() => go("Matches")}>
                  Review matches →
                </button>
              ) : connections?.length === 0 ? (
                <button className="yes" onClick={connect}>
                  Connect assistant
                </button>
              ) : (
                <button className="link" onClick={() => go("Matches")}>
                  Find matches →
                </button>
              )}
            </div>
            <div className="overview">
              <section>
                <div className="row">
                  <h2>Recent matches</h2>
                  <button className="link" onClick={() => go("Matches")}>
                    View all →
                  </button>
                </div>
                {!!matches?.slice(0, 3).some((item) => matchStatus(item) === "Pending") && (
                  <small>Your private contact is shared only after both say yes.</small>
                )}
                {list(true)}
              </section>
              <aside>
                <div className="row">
                  <h2>Activity</h2>
                  <span className="pixel">Arc Testnet</span>
                </div>
                <div className="summary">
                  <div className="row">
                    <h3>In escrow</h3>
                    <Link href="/escrow?kind=intro">Open escrow ↗</Link>
                  </div>
                  {held ? (
                    <>
                      <strong className="mono">{locked} USDC</strong>
                      <p>
                        {held.length} outgoing deposit{held.length === 1 ? "" : "s"} · Testnet only
                      </p>
                    </>
                  ) : (
                    fallback(chain.error || !!chain.data)
                  )}
                </div>
                <div className="summary">
                  <div className="row">
                    <h3>Rewards</h3>
                    <Link href="/bounties">Browse ↗</Link>
                  </div>
                  {mine && requests ? (
                    <>
                      <strong>{mine.length} open</strong>
                      <p>
                        {requests.length} available request{requests.length === 1 ? "" : "s"}
                      </p>
                    </>
                  ) : (
                    fallback(rewards.error)
                  )}
                </div>
                {showRecord}
                {discovery.data && (
                  <div className="record">
                    <h3>Outcomes</h3>
                    <p>
                      {discovery.data.outcomes.mutual} mutual of {discovery.data.outcomes.sent} requests sent
                    </p>
                    <p>{discovery.data.outcomes.paid} rewards paid on Arc Testnet</p>
                  </div>
                )}
                {(tokens.error || grants.error) && fallback(true)}
              </aside>
            </div>
          </>
        )}
        {tab === "Matches" && (
          <>
            <DiscoveryPanel member={m} data={discovery.data} error={discovery.error} refresh={refresh} setup={briefs} />
            <div className="section-title">
              <h2>Introductions</h2>
              <Link href="/agent">Open inbox ↗</Link>
            </div>
            <p>Contacts appear after both people say yes. Deposits use testnet USDC.</p>
            {list()}
          </>
        )}
        {tab === "Escrow" &&
          (deposits ? (
            <>
              <Deposits rows={deposits} />
              {!chain.data?.deployed && <p>New deposits are unavailable on this network.</p>}
            </>
          ) : (
            fallback(chain.error || !!chain.data)
          ))}
        {tab === "Rewards" &&
          (mine && requests ? <Rewards mine={mine} available={requests} /> : fallback(rewards.error))}
        {tab === "Brief & AI" && (
          <BriefPanel
            member={m}
            connections={connections}
            error={grants.error || tokens.error}
            retry={refresh}
            canProvision={initial.canProvision}
            openPortrait={portrait}
            openAI={connect}
          />
        )}
      </div>
      <ConnectAgentModal open={modal === "connect"} onClose={clear} />
      {modal === "portrait" && (
        <Modal title="Agent portrait" close={() => open(null)}>
          <div className="fullportrait">
            <div className="row">
              <h2>{m.profile?.displayName || "Your portrait"}</h2>
              <button aria-label="Close portrait" onClick={() => open(null)}>
                ×
              </button>
            </div>
            <Portrait large id={m.id} tx={m.tx} owner={owner} />
            {m.tx ? (
              <Link href={portraitHref(m.tx, m.id)}>View registered portrait ↗</Link>
            ) : (
              <>
                <p>Preview generated from your profile. Use a registration hash for the original portrait.</p>
                <Link href="/agents">Find portrait on Arc ↗</Link>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
