"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Modal } from "@/components/Modal";
import type { Discovery, Suggestion, Answer, Check } from "@/lib/fit";
import { api, type Member } from "./useMember";
import { FeedState } from "./Activity";
import { Portrait } from "./Portrait";

const labels = { yes: "Yes", no: "No", discuss: "Let’s discuss" };
const methods = { topics: "Topic match", model: "AI review", mixed: "AI & topics" };
type Choice = "request" | "dismiss" | "ask" | "reply";

export function DiscoveryPanel({
  data,
  error,
  member: m,
  refresh,
  setup,
}: {
  data?: Discovery;
  error: boolean;
  member: Member;
  refresh: () => void;
  setup: () => void;
}) {
  const [selected, select] = useState<string>("");
  const [reply, setReply] = useState<Answer>();
  const cards = data?.suggestions ?? [];
  const questions = data?.checks ?? [];
  const card = cards.find((s) => s.id === selected);
  const question = questions.find((q) => q.id === selected);
  const item = card || question;
  const busy = !!m.busy;
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const id = params.get("review");
    if (!id) return;
    select(id);
    params.delete("review");
    history.replaceState(history.state, "", location.pathname + "?" + params.toString());
  }, []);
  function close() {
    select("");
    setReply(undefined);
  }
  function find() {
    void m.perform("find", async () => {
      const result = await api<Discovery>("match", {});
      refresh();
      if (!result.suggestions.length) m.setNote("No compatible briefs yet. Try updating your preferences.");
    });
  }
  function decide(row: Suggestion | Check, action: Choice, answer?: Answer) {
    void m.perform(action, async () => {
      try {
        await api("match/decision", { id: row.id, action, answer, confirmed: true });
        m.setNote(
          {
            request: "Introduction requested. Waiting for their reply.",
            dismiss: "Suggestion hidden.",
            ask: "Question sent. No contacts shared.",
            reply: "Reply sent. No contacts shared.",
          }[action],
        );
      } finally {
        close();
        refresh();
      }
    });
  }
  if (!m.profile)
    return (
      <div className="search-panel">
        <p>Save a brief to see private suggestions.</p>
        <button className="link" onClick={setup}>
          Set up your brief →
        </button>
      </div>
    );
  return (
    <section className="search-panel">
      <div className="section-title">
        <h2>Private suggestions</h2>
        <button className="yes" disabled={busy} onClick={find}>
          {m.busy === "find" ? "Searching…" : "Find matches"}
        </button>
      </div>
      <p>Search privately. Only you can send a question or request an introduction.</p>
      {!data ? (
        <FeedState error={error} retry={refresh} />
      ) : (
        <>
          {selected && !item && (
            <p role="status">
              This suggestion is no longer available.{" "}
              <button className="link" onClick={close}>
                Dismiss
              </button>
            </p>
          )}
          {questions.map((q) => (
            <article className="entry question" key={q.id}>
              <div>
                <span className="pixel">Incoming question</span>
                <h3>{q.role}</h3>
                <p>{q.question}</p>
              </div>
              {q.answer ? (
                <span className="pixel">You replied · {labels[q.answer]}</span>
              ) : (
                <button className="outlined" disabled={busy} onClick={() => select(q.id)}>
                  Review question
                </button>
              )}
            </article>
          ))}
          {!cards.length && (
            <div className="search-empty">
              No suggestions yet.{" "}
              <button className="link" onClick={setup}>
                Update your brief →
              </button>
            </div>
          )}
          {cards.map((s) => (
            <article className="intro" key={s.id}>
              <div className="intro-face">
                <Portrait mini owner={s.id} id="" seed={s.portrait} />
              </div>
              <div className="intro-copy">
                <div className="intro-title">
                  <h3>{s.role || "Potential match"}</h3>
                  <span className="pixel">{methods[s.method]}</span>
                </div>
                <p>{s.offer}</p>
                <p className="fit-line">{s.why}</p>
                {!!s.agreed.length && <small>{s.agreed.join(" · ")}</small>}
                {s.asked && (
                  <p className="contact">
                    {s.answer ? "Their answer · " + labels[s.answer] : "Question sent · Waiting for a reply"}
                  </p>
                )}
                <div className="actions">
                  {s.answer !== "no" && (
                    <button className="outlined" disabled={busy} onClick={() => select(s.id)}>
                      Review fit →
                    </button>
                  )}
                  <button className="link" disabled={busy} onClick={() => decide(s, "dismiss")}>
                    Hide suggestion
                  </button>
                </div>
              </div>
            </article>
          ))}
          {!!data.rewards.length && (
            <div className="related">
              <h3>Related rewards</h3>
              <small>Introduction bounties · Arc Testnet only</small>
              {data.rewards.map((r) => (
                <div key={r.id} className="entry">
                  <div>
                    <h4>{r.brief}</h4>
                    <span className="pixel">{r.funded ? "Funded" : "Not funded"}</span>
                  </div>
                  <div className="right">
                    <div className="mono">{r.amountUsdc} test USDC</div>
                    <Link href={"/bounties?refer=" + encodeURIComponent(r.id)}>Review reward ↗</Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {item && (
        <Modal title="Review introduction" close={close}>
          <div className="fit-review">
            <div className="row">
              <span className="pixel">{card ? "Private review" : "Incoming question"}</span>
              <button aria-label="Close review" onClick={close}>
                ×
              </button>
            </div>
            <h2>{item.role}</h2>
            <p>{item.offer}</p>
            {card && (
              <>
                <h3>What you need</h3>
                <p>{card.why}</p>
                <h3>What you offer</h3>
                <p>{card.reciprocal}</p>
                <h3>Working terms</h3>
                <p>{card.agreed.join(" · ") || "No shared preferences confirmed."}</p>
                {!!card.unknown.length && <small>Still to confirm · {card.unknown.join(", ")}</small>}
              </>
            )}
            <h3>{question ? "Their question" : card?.asked ? "Your question" : "Ask before meeting"}</h3>
            <p>{item.question}</p>
            {card && (
              <>
                {card.asked ? (
                  <p className="contact">
                    {card.answer ? "Their answer · " + labels[card.answer] : "Waiting for a reply."}
                  </p>
                ) : (
                  <>
                    <small>Send this question with your role and offer. Your private contact stays hidden.</small>
                    <button className="outlined" disabled={busy} onClick={() => decide(card, "ask")}>
                      Send question
                    </button>
                  </>
                )}
                {(!card.asked || card.answer === "yes" || card.answer === "discuss") && (
                  <div className="send-intro">
                    <p>
                      Requesting an introduction counts as your yes. Once both owners agree, you share names, wallets,
                      agent IDs and private contacts.
                    </p>
                    <button className="yes" disabled={busy} onClick={() => decide(card, "request")}>
                      Say yes & request intro
                    </button>
                  </div>
                )}
              </>
            )}
            {question && (
              <>
                <small>Replying does not accept an introduction or share your contact.</small>
                <div className="actions">
                  {(["yes", "discuss", "no"] as const).map((a) => (
                    <button
                      key={a}
                      className="outlined"
                      disabled={busy}
                      aria-pressed={reply === a}
                      onClick={() => setReply(a)}
                    >
                      {labels[a]}
                    </button>
                  ))}
                </div>
                <button className="yes" disabled={!reply || busy} onClick={() => decide(question, "reply", reply)}>
                  Send reply
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
