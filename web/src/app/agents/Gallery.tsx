"use client";
import { useEffect, useState, useRef, useMemo } from "react";
import { createPublicClient, http, isHash, type Hash } from "viem";
import { arcTestnet, explorerTx, ARC_IDENTITY, explorerAddress } from "../../lib/chain";
import { generate, registeredIds, samples, paint, type Origin } from "../../lib/portrait";
import "./gallery.css";

const rpc = createPublicClient({ chain: arcTestnet, transport: http(undefined, { timeout: 10000, retryCount: 0 }) });

function Avatar({
  source,
  live = false,
  run = 0,
  paused = false,
}: {
  source: Origin;
  live?: boolean;
  run?: number;
  paused?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0);
  const design = useMemo(() => generate(source), [source]);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!live || (reduce && !run)) {
      paint(ctx, design, 0, 1);
      return;
    }
    if (paused) return;
    let frame = 0,
      last = -100;
    const start = performance.now() - elapsed.current;
    function tick(now: number) {
      if (now - last > 40) {
        elapsed.current = Math.max(0, now - start);
        const t = elapsed.current / 1000;
        paint(ctx, design, t, Math.min(1, t / 1.65));
        last = now;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [design, live, paused, run]);
  const size = live ? 896 : 448;
  return <canvas aria-label={"ASCII portrait of agent " + source.id} ref={ref} width={size} height={size} />;
}

function download(source: Origin) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1344;
  paint(canvas.getContext("2d")!, generate(source), 0, 1);
  const a = document.createElement("a");
  a.download = "pairc-" + (source.demo ? "sample-" : "arc-") + source.id + ".png";
  a.href = canvas.toDataURL();
  a.click();
}

export default function Gallery() {
  const [choice, select] = useState<Origin | null>(null);
  const [query, update] = useState("");
  const [issue, report] = useState("");
  const [loading, busy] = useState(false);
  const [options, setOptions] = useState<Origin[]>([]);
  const [run, replay] = useState(0);
  const [paused, pause] = useState(false);
  const [copy, setCopy] = useState("Copy link");
  const request = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const show = (o: Origin | null, write = true) => {
    request.current++;
    busy(false);
    select(o);
    report("");
    setOptions([]);
    setCopy("Copy link");
    pause(false);
    replay(0);
    if (write) {
      const suffix = o ? (o.demo ? "?sample=" + o.id : "?tx=" + o.tx + "&id=" + o.id) : "";
      history.pushState(null, "", location.pathname + suffix);
    }
    window.scrollTo(0, 0);
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  };
  const lookup = async (hash: string, id?: string) => {
    const ticket = ++request.current;
    busy(true);
    report("");
    setOptions([]);
    try {
      if (!isHash(hash)) throw new Error("Enter the full transaction hash starting with 0x.");
      if ((await rpc.getChainId()) !== arcTestnet.id) throw new Error("Unexpected network.");
      const receipt = await rpc.getTransactionReceipt({ hash: hash as Hash });
      if (ticket !== request.current) return;
      if (receipt.transactionHash.toLowerCase() !== hash.toLowerCase() || receipt.status !== "success")
        throw new Error("No successful transaction found.");
      const origins = registeredIds(receipt)
        .filter((n) => id === undefined || n === id)
        .map((n) => ({ tx: receipt.transactionHash, id: n, demo: false }));
      if (!origins.length) throw new Error("No matching ERC-8004 registration on Arc Testnet.");
      if (origins.length === 1) show(origins[0], id === undefined);
      else setOptions(origins);
    } catch (e) {
      if (ticket === request.current)
        report(
          e instanceof Error && e.name === "Error"
            ? e.message
            : "Could not read the receipt. Check the hash and try again.",
        );
    } finally {
      if (ticket === request.current) busy(false);
    }
  };
  useEffect(() => {
    const pending = request;
    function read() {
      const p = new URLSearchParams(location.search);
      const tx = p.get("tx");
      show(samples.find((o) => o.id === p.get("sample") && !tx) || null, false);
      if (tx) {
        update(tx);
        void lookup(tx, p.get("id") ?? undefined);
      }
    }
    read();
    window.addEventListener("popstate", read);
    return () => {
      pending.current++;
      window.removeEventListener("popstate", read);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const design = choice && generate(choice);
  return (
    <div className="portraits">
      {choice && design ? (
        <div>
          <div className="pg-bar">
            <button onClick={() => show(null)}>← All portraits</button>
            <small>{choice.demo ? "Demo portrait" : "Arc Testnet · Registration found"}</small>
          </div>
          <div className="pg-single">
            <div>
              <Avatar key={choice.tx + choice.id + run} source={choice} live paused={paused} run={run} />
              <div className="pg-player">
                <button
                  onClick={() => {
                    pause(false);
                    replay(run + 1);
                  }}
                >
                  ↻ Replay birth
                </button>
                <button onClick={() => pause(!paused)}>{paused ? "Play" : "Pause"}</button>
              </div>
            </div>
            <div>
              <small>PAIRC / ASCII CMYK · V1</small>
              <h1 ref={heading} tabIndex={-1}>
                Agent <em>#{choice.id}</em>
              </h1>
              <p>
                {choice.demo
                  ? "A fictional registration for exploring the generator. No token was minted."
                  : "This portrait comes from a registration event. It does not prove current ownership or change the NFT metadata."}
              </p>
              <dl>
                {[
                  ["Shape", design.lobes + " lobes"],
                  ["Primary ink", ["Cyan", "Magenta", "Yellow"][design.primary]],
                  ["Alphabet", design.texture],
                  ["Motion", design.pace < 1.85 ? "Calm" : design.pace < 2.5 ? "Steady" : "Lively"],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <small>{choice.demo ? "Sample hash" : "Registration transaction"}</small>
              <div className="pg-hash">
                {choice.demo ? (
                  choice.tx
                ) : (
                  <a href={explorerTx(choice.tx)} target="_blank" rel="noreferrer">
                    {choice.tx} ↗
                  </a>
                )}
              </div>
              <div className="pg-buttons">
                <button className="pg-dark" onClick={() => download(choice)}>
                  Save PNG ↓
                </button>
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(location.href);
                      setCopy("Copied");
                    } catch {
                      setCopy("Use address bar");
                    }
                  }}
                >
                  {copy}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="pg-lead">
            <h1 ref={heading} tabIndex={-1}>
              Agent portraits<em>.</em>
            </h1>
            <div>
              <p>
                A registration on Arc gives each agent a face. Its transaction hash and agent ID shape the silhouette,
                ink and motion.
              </p>
              <a className="pg-story" href="/agents/story">
                How a transaction becomes a face ↗
              </a>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void lookup(query.trim());
            }}
          >
            <label htmlFor="portrait-tx">Find your portrait</label>
            <input
              id="portrait-tx"
              placeholder="Registration transaction hash · 0x…"
              value={query}
              onChange={(e) => update(e.target.value)}
              required
              maxLength={100}
              disabled={loading}
            />
            <button className="pg-dark" disabled={loading}>
              {loading ? "Reading Arc…" : "View portrait ↗"}
            </button>
          </form>
          {issue && (
            <p className="pg-error" role="alert">
              {issue}
            </p>
          )}
          {options.length > 0 && (
            <div className="pg-buttons">
              Choose an agent{" "}
              {options.map((o) => (
                <button key={o.id} onClick={() => show(o)}>
                  #{o.id}
                </button>
              ))}
            </div>
          )}
          <div className="pg-bar">
            <h2>Sample gallery</h2>
            <small>12 DEMOS / CMYK</small>
          </div>
          <div className="pg-grid">
            {samples.map((o) => (
              <button key={o.id} onClick={() => show(o)}>
                <Avatar source={o} />
                <span>
                  Agent #{o.id} <i>↗</i>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      <details>
        <summary>How the portrait is made</summary>
        <p>
          Pairc reads a public Registered event from the{" "}
          <a href={explorerAddress(ARC_IDENTITY)}>ERC-8004 registry on Arc Testnet ↗</a>. Version 1 uses the chain,
          registry, transaction hash and token ID to select the shape, ASCII characters, colors and motion. The same
          registration always produces the same design. No wallet signature, mint or payment is required to view a
          portrait. Samples use fictional hashes.
        </p>
      </details>
    </div>
  );
}
