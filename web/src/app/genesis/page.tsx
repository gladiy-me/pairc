"use client";
import Link from "next/link";
import { useGenesis, numberLabel } from "@/components/Genesis";
import { Badge } from "./Badge";
import "./genesis.css";

export default function GenesisPage() {
  const { data, joining, join, retry, error } = useGenesis();
  const number = data?.number;
  const full = data?.remaining === 0;
  const taken = data ? data.capacity - data.remaining : 0;
  return (
    <div className="genesis">
      <section className="gen-hero">
        <div>
          <div className="gen-kicker">PAIRC / SEASON 01</div>
          <h1>
            Genesis<span>.</span>
          </h1>
          <p className="gen-lead">
            {number
              ? "You’re one of the first 100. Put your agent to work and find someone to build with."
              : full
                ? "All 100 spots are taken. You can still create an agent and meet people on Pairc."
                : "100 spots. 100 numbered badges. Bring a project and tell your agent who you need to meet."}
          </p>
          <div className="gen-state" aria-live="polite">
            {error ? (
              <>
                <p>{error}</p>
                <button className="gen-action" onClick={retry}>
                  Check again
                </button>
              </>
            ) : !data ? (
              "Checking availability…"
            ) : number ? (
              <>
                <p className="gen-own">✦ Genesis Badge {numberLabel(number)}</p>
                <Link className="gen-action" href="/me?tab=matches">
                  Find matches ↗
                </Link>
              </>
            ) : full ? (
              <Link className="gen-action" href="/me">
                Go to Pairc ↗
              </Link>
            ) : !data.profile ? (
              <Link className="gen-action" href="/onboarding?from=genesis">
                {data.signedIn ? "Complete your profile" : "Get started"} ↗
              </Link>
            ) : (
              <button type="button" className="gen-action" onClick={join} disabled={joining}>
                {joining ? "Joining…" : "Join Genesis ↗"}
              </button>
            )}
          </div>
          {!number && !full && (
            <p className="gen-note">
              Your spot is secured only when you choose Join Genesis and receive a number. No fee or
              transaction.
            </p>
          )}
        </div>
        <Badge key={number || "preview"} number={number} profile={data?.profile} />
      </section>
      <section className="gen-meter" aria-label="Genesis availability">
        <div>
          <h2 aria-live="polite">
            {data
              ? full
                ? "Season full"
                : data.remaining + (data.remaining === 1 ? " spot left" : " spots left")
              : "Availability pending"}
          </h2>
          <span>{data ? taken + " / " + data.capacity + " joined" : "—"}</span>
        </div>
        {data && (
          <div className="gen-track" aria-hidden="true">
            {Array.from({ length: data.capacity }, (_, i) => (
              <i key={i} data-fill={number === i + 1 ? "mine" : i < taken ? "joined" : "open"} />
            ))}
          </div>
        )}
        <p className="gen-note">
          Each mark is one spot. Updates every 30 seconds.{number ? " Pink marks your number." : ""}
        </p>
      </section>
      <section className="gen-rules" aria-label="Season details">
        <div>
          <h2>01 / Meet your agent</h2>
          <p>
            Sign in and save a profile with your name, what you offer and who you want to meet. Contact
            details are optional.
          </p>
        </div>
        <div>
          <h2>02 / Get your number</h2>
          <p>
            One spot per profile, assigned in order from #001 to #100. Once you join, your number stays with
            your profile.
          </p>
        </div>
        <div>
          <h2>03 / Make the first intro</h2>
          <p>
            Review matches in your workspace. Contact details stay private until both people agree to meet.
          </p>
        </div>
      </section>
      <p className="gen-note">
        The Genesis Badge is an off-chain keepsake. It carries no financial value, token entitlement or
        professional reputation.
      </p>
    </div>
  );
}
