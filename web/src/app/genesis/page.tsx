"use client";
import Link from "next/link";
import { useGenesis, numberLabel } from "@/components/Genesis";
import { Badge } from "./Badge";
import "./genesis.css";
import { Registration } from "./Registration";
import { explorerTx } from "@/lib/chain";
import { portraitHref } from "@/lib/identity";

export default function GenesisPage() {
  const { data, joining, join, retry, error } = useGenesis();
  const proof = data?.registration;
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
                : "100 spots. Your Arc registration shapes your ASCII agent. Claim a numbered badge and find your first collaborator."}
          </p>
          <section className="gen-meter" aria-label="Genesis availability">
            <div>
              <h2 aria-live="polite">
                {data
                  ? full
                    ? "Season full"
                    : data.remaining + (data.remaining === 1 ? " spot left" : " spots left")
                  : "Season availability"}
              </h2>
              <span>{data ? taken + " / " + data.capacity + " joined" : "—"}</span>
            </div>
            <div className="gen-track" style={{visibility:data?"visible":"hidden"}} aria-hidden="true">
                {Array.from({ length: data?.capacity ?? 100 }, (_, i) => (
                  <i key={i} data-fill={number === i + 1 ? "mine" : i < taken ? "joined" : "open"} />
                ))}
              </div>
            <p className="gen-note">
              Each mark is one spot. Updates every 30 seconds.{number ? " Pink marks your number." : ""}
            </p>
          </section>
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
            ) : full && (!data.profile || !!proof) ? (
              <Link className="gen-action" href="/me">
                Go to Pairc ↗
              </Link>
            ) : !data.profile ? (
              <Link className="gen-action" href="/onboarding?from=genesis">
                {data.signedIn ? "Complete your profile" : "Get started"} ↗
              </Link>
            ) : !data.wallet ? (
              <p>Sign in with your Arc wallet to verify an agent.</p>
            ) : !proof ? (
              <Registration
                key={data.profile}
                profile={data.profile}
                wallet={data.wallet}
                full={full}
                id={data.agentId}
                onVerified={retry}
              />
            ) : (
              <button type="button" className="gen-action" onClick={join} disabled={joining}>
                {joining ? "Joining…" : "Join Genesis ↗"}
              </button>
            )}
          </div>
          {full && !number && !proof && data?.profile && (
            <p className="gen-note">Registration is for your Pairc profile only. No season spots remain.</p>
          )}
          {proof && (
            <div className="gen-proof">
              <span>ERC-8004 #{proof.id} · Arc Testnet</span>
              <a className="gen-link" href={explorerTx(proof.tx)} target="_blank" rel="noreferrer">
                View on Arc Explorer ↗
              </a>
              <Link className="gen-link" href={portraitHref(proof.tx, proof.id)}>
                Replay portrait ↗
              </Link>
            </div>
          )}
          {!number && !full && (
            <p className="gen-note">
              {proof
                ? "Your registration is verified. Join Genesis to secure a number. No additional transaction."
                : "Registration does not reserve a place. Numbers are assigned when you choose Join Genesis."}
            </p>
          )}
        </div>
        <Badge
          key={[number, proof?.tx, data?.profile].join("-")}
          number={number}
          profile={data?.profile}
          registration={proof}
        />
      </section>
      <section className="gen-rules" aria-label="Season details">
        <div>
          <h2>01 / Save your profile</h2>
          <p>
            Sign in and save a profile with your name, what you offer and who you want to meet. Contact details are
            optional.
          </p>
        </div>
        <div>
          <h2>02 / Register on Arc</h2>
          <p>
            Confirm a registration in your wallet or verify an existing transaction. Its hash and your agent ID
            determine your portrait.
          </p>
        </div>
        <div>
          <h2>03 / Claim your number</h2>
          <p>
            Choose Join Genesis for the next available number, #001 to #100. One badge per profile and registered agent.
          </p>
        </div>
      </section>
      <p className="gen-note">
        The Genesis Badge is an off-chain keepsake. It carries no financial value, token entitlement or professional
        reputation.
      </p>
    </div>
  );
}
