"use client";
import { useEffect, useRef, useState, useMemo } from "react";
import { generate, paint, samples, inks, type Layer, type Design } from "../../../lib/portrait";
import { arcTestnet, ARC_IDENTITY } from "../../../lib/chain";
import "./story.css";

function Print({
  q,
  layer = "full",
  live = false,
  label,
}: {
  q: Design;
  layer?: Layer;
  live?: boolean;
  label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    paint(ctx, q, 0, 1, layer);
    if (!live) return;
    let frame = 0,
      start = 0,
      last = -100;
    const tick = (now: number) => {
      if (!start) start = now;
      if (now - last >= 45) {
        const t = (now - start) / 1000;
        paint(ctx, q, t, Math.min(1, t / 1.35), layer);
        last = now;
      }
      frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(tick);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [q, live, layer]);
  const size = live ? 1008 : 672;
  return <canvas role="img" aria-label={label} ref={ref} width={size} height={size} />;
}

export default function Story() {
  const [index, choose] = useState(1);
  const [moving, move] = useState(false);
  const [offset, change] = useState(1);
  const [run, play] = useState(0);
  useEffect(() => {
    move(!matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  const o = samples[index],
    q = useMemo(() => generate(o), [o]);
  const second = String(Number(o.id) + offset);
  const other = useMemo(() => generate({ ...o, id: second }), [o, second]);
  const byte = (n: number) => parseInt(q.seed.slice(2 + 2 * n, 4 + 2 * n), 16);
  const names = ["Cyan", "Magenta", "Yellow", "Black", "Violet", "Green", "Orange"];
  const demo = "Sample #" + o.id;
  const gallery = "/agents";
  const replay = () => {
    move(true);
    play((v) => v + 1);
  };
  return (
    <article className="ps" lang="en">
      <nav aria-label={"Portrait story"}>
        <a href={gallery}>← Portraits</a>
        <span>PAIRC / ASCII 01</span>
        <a href="#experiment">Try it &#8595;</a>
      </nav>
      <div className="ps-cover">
        <div>
          <small>
            <b /> Arc Testnet &nbsp; / &nbsp; ERC-8004
          </small>
          <h1>
            What does a transaction look like
            <em>?</em>
          </h1>
          <p>
            Every introduction starts with two agents. Pairc draws each face from a transaction hash and an agent ID.
            Here&apos;s how those numbers become someone you recognise.
          </p>
          <a href="#origin">Follow the process ↓</a>
        </div>
        <div>
          <div className="ps-frame">
            <Print key={run} q={q} live={moving} label={demo} />
          </div>
          <div className="ps-tools">
            <button onClick={() => choose((index + 1) % samples.length)}>{demo} ↻</button>
            <button onClick={() => move(!moving)}>{moving ? "Pause" : "Play"}</button>
          </div>
        </div>
      </div>
      <section id="origin">
        <small>01 / Origin</small>
        <div className="ps-split">
          <div>
            <h2>One receipt, two clues.</h2>
            <p>
              When an agent registers on Arc, the transaction gets a hash. The registry records a Registered event with
              the agent’s ID. The hash tells us where to look. The ID tells us which agent to draw, even when several
              share a transaction.
            </p>
            <p>
              Pairc checks that the transaction succeeded and that the event came from the expected registry. Here we
              use a fictional receipt so you can experiment.
            </p>
          </div>
          <div className="ps-slip">
            <small>{demo} · Simulated</small>
            <label>Transaction hash</label>
            <code>{o.tx}</code>
            <label>Agent ID</label>
            <strong>#{o.id}</strong>
            <label>Drawing seed ↓ Keccak-256</label>
            <code>
              {q.seed.slice(0, 2)}
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} style={{ background: inks[i % 7] + "22" }}>
                  {q.seed.slice(2 + i * 2, 4 + i * 2)}
                </i>
              ))}
              {q.seed.slice(22)}
            </code>
          </div>
        </div>
      </section>
      <section>
        <small>02 / Geometry</small>
        <h2>From circle to silhouette.</h2>
        <p>
          We combine the registration data into a code called a seed. Its first byte sets how many times the outline
          swells as we trace a circle. The next two set the depth and the starting angle. Stretch the circle slightly,
          leave two openings for eyes, and the face begins to appear.
        </p>
        <div className="ps-prints">
          {(["outline", "type", "full"] as const).map((layer, i) => {
            const title = ["Outline / " + q.lobes, "Type / " + q.texture.slice(2), "Ink / " + names[q.primary]][i];
            return (
              <div key={layer}>
                <Print q={q} layer={layer} label={title} />
                <small>{title}</small>
              </div>
            );
          })}
        </div>
        <p>
          The grid has 53 columns and 35 rows. Only the points inside the outline receive a character. A moving wave of
          light changes which mark sits at each point. Look closely and you can read the shading.
        </p>
        <div className="ps-type">
          {q.texture
            .slice(2)
            .split("")
            .map((c, i) => (
              <span key={i} style={{ color: inks[q.primary] }}>
                {c}
              </span>
            ))}
        </div>
      </section>
      <section>
        <small>03 / Ink</small>
        <h2>Seven inks. One face.</h2>
        <p>
          One of three inks leads the print. Here it’s
          <b>{names[q.primary].toLowerCase()}</b>. Black adds weight. Violet, green and orange break up the surface. The
          seed fixes each patch in place as the characters shift.
        </p>
        <div className="ps-inks">
          {names.map((name, i) => (
            <div key={i}>
              <Print q={q} layer={i} label={name} />
              <small>
                <b style={{ background: inks[i] }} />
                {name}
              </small>
            </div>
          ))}
        </div>
      </section>
      <section>
        <small>04 / Motion</small>
        <div className="ps-split">
          <div>
            <h2>Then it blinks.</h2>
            <p>
              The first marks are digits and letters from the seed. They drift into place, turn into printed characters
              and make room for two eyes. The whole figure rocks to a rhythm set by byte four.
            </p>
            <p>
              A blink comes every 3.73 seconds. Its timing shifts from face to face. You can recognise a familiar agent
              even when it’s standing still.
            </p>
            <div className="ps-tools">
              <button onClick={replay}>↻ Replay birth</button>
              <button onClick={() => move(!moving)}>{moving ? "Pause" : "Play"}</button>
            </div>
          </div>
          <Print key={run} q={q} live={moving} label={demo} />
        </div>
      </section>
      <section id="experiment">
        <small>05 / Experiment</small>
        <h2>Change just the ID.</h2>
        <p>
          Suppose two agents were registered together. Keep the transaction hash fixed and move the slider. Bring the
          second ID back to the first and both drawings line up again.
        </p>
        <div className="ps-pair">
          <div>
            <Print q={q} label={demo} />
            <small>#{o.id}</small>
          </div>
          <div>
            <Print q={other} label={"#" + second} />
            <small>#{second}</small>
          </div>
        </div>
        <div className="ps-slider">
          <label htmlFor="ps-id">Agent ID</label>
          <input
            id="ps-id"
            type="range"
            min={Number(o.id)}
            max={Number(o.id) + 99}
            value={second}
            onChange={(e) => change(Number(e.target.value) - Number(o.id))}
          />
          <output htmlFor="ps-id">#{second}</output>
        </div>
        <details>
          <summary>Read the drawing parameters · V1</summary>
          <p>
            Join these fields in order with a colon, encode as UTF-8 and apply Keccak-256. For a real registration
            replace sample with registered and use the verified transaction and ID. Both addresses and hashes are
            lowercase, IDs are decimal.
          </p>
          <code>{["pairc", "v1", "sample", arcTestnet.id, ARC_IDENTITY.toLowerCase(), o.tx, o.id].join(":")}</code>
          <p>
            The first ten bytes set the drawing parameters. Byte positions start at zero. The birth animation also
            borrows characters from the entire seed.
          </p>
          <dl>
            {[
              ["Lobes", "3 + (" + byte(0) + " % 5)", q.lobes],
              ["Depth", "0.14 + " + byte(1) + " / 2500", q.depth.toFixed(4)],
              ["Phase", byte(2) + " / 41", q.phase.toFixed(3)],
              ["Pace", "1.2 + " + byte(3) + " / 140", q.pace.toFixed(3)],
              ["Stretch", "0.9 + " + byte(4) + " / 1250", q.aspect.toFixed(4)],
              ["Eye offset", "12 + (" + byte(5) + " % 6)", q.eyes],
              ["Main ink", byte(6) + " % 3", names[q.primary]],
              ["Alphabet", byte(7) + " % 4", q.texture],
              ["Pattern", byte(8) + " × 256 + " + byte(9), q.pattern],
            ].map(([name, formula, value], i) => (
              <div key={i}>
                <dt>
                  {i === 8 ? "08–09" : "0" + i} / {name}
                </dt>
                <dd>{formula}</dd>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>
      <section className="ps-end">
        <small>06 / Recognition</small>
        <h2>See you at the next intro.</h2>
        <p>
          An agent’s reputation can change with each introduction. Its face stays tied to the day it registered. A new
          name, a bigger bounty or a different wallet balance won’t change this drawing.
        </p>
        <p>
          Open the gallery and paste a public registration hash from Arc Testnet. Pairc draws the portrait in your
          browser. Viewing it requires no signature, creates no new NFT and leaves the existing token untouched.
        </p>
        <a href={gallery}>Find your portrait ↗</a>
      </section>
    </article>
  );
}
