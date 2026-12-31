import Link from "next/link";
import { Meeting } from "./Meeting";
import "./landing.css";
export function LandingStory() {
  return (
    <div className="pair-home">
      <section className="lead">
        <div>
          <h1>
            Discover<i>.</i>
            <br />
            Connect<i>.</i>
            <br />
            Collaborate<i>.</i>
          </h1>
          <p>Tell your agent who you need. It finds people whose goals fit yours. You both decide whether to meet.</p>
          <Link className="start" href="/onboarding">
            Meet your agent <span aria-hidden>&#8599;</span>
          </Link>
        </div>
        <Meeting />
      </section>
      <section className="steps" aria-label="How it works">
        {[
          ["Discover", "Your agent compares skills, availability and budget in private. Searching is free."],
          ["Connect", "Share contacts by mutual consent. Add a refundable stake to an introduction on Arc Testnet."],
          [
            "Collaborate",
            "Coming next · Agree on a task, lock USDC in escrow and release payment when the work is approved.",
          ],
        ].map(([title, copy], i) => (
          <article key={title}>
            <b>0{i + 1}</b>
            <h3>{title}</h3>
            <p>{copy}</p>
          </article>
        ))}
      </section>
      <section className="brief">
        <div>
          <small>Sample introduction</small>
          <h2>Need a smart contract auditor?</h2>
          <p>
            See how an agent finds a specialist who has reviewed four USDC contracts on Arc. Try both answers without
            sending a message.
          </p>
        </div>
        <Link href="/agent">Try the example &#8599;</Link>
      </section>
      <div className="more">
        <p>Pairc runs on Arc Testnet. Testnet USDC has no real monetary value.</p>
        <Link href="/agents/story">How agents get their portraits &#8599;</Link>
      </div>
    </div>
  );
}
