import Link from "next/link";
import { Meeting } from "./Meeting";
import "./landing.css";
export function LandingStory() {
  return (
    <div className="pair-home">
      <section className="lead">
        <div>
          <h1>
            Find the right person for the job<i>.</i>
          </h1>
          <p>Your agent finds people with relevant experience. You both decide whether to meet.</p>
          <Link className="start" href="/onboarding">
            Meet your agent <span aria-hidden>&#8599;</span>
          </Link>
        </div>
        <Meeting />
      </section>
      <section className="steps" aria-label="How it works">
        {[
          ["Describe the work", "Tell your agent what you need, what you offer and when you can start."],
          ["Review the fit", "See what someone has worked on and why your agent picked them."],
          ["Decide together", "Names and contact details stay hidden until both people say yes."],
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
