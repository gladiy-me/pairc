"use client";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { chapters, chapterAt, endTime, makeEncounter } from "../lib/encounter";
import { samples, generate, paint, type Design } from "../lib/portrait";

export function SampleFace() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    paint(ref.current!.getContext("2d")!, generate(samples[1]), 0, 1);
  }, []);
  return <canvas aria-hidden ref={ref} width={240} height={240} style={{ width: 64, height: 64, flexShrink: 0 }} />;
}

export function SampleMatch() {
  const [pair] = useState<[Design, Design]>(() => [generate(samples[0]), generate(samples[1])]);
  return (
    <div className="mx-auto mt-3 w-full max-w-[264px]" aria-hidden="true">
      <MeetingCanvas pair={pair} />
    </div>
  );
}

const captions = [
  "Searching for a Solidity developer",
  "A developer fits the brief",
  "Both owners say yes",
  "It’s a match",
  "Locking test USDC",
  "Work approved · test USDC credited",
];
type Playback = { start: number; run: number };

export function MeetingCanvas({
  pair,
  playback,
  paused,
  onProgress,
}: {
  pair?: [Design, Design];
  playback?: Playback;
  paused?: boolean;
  onProgress?: (time: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const position = useRef(0);
  useEffect(() => {
    position.current = playback?.start ?? 0;
  }, [playback]);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d");
    if (!ctx) return;
    const draw = makeEncounter(ctx, pair);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const end = pair ? 4.65 : endTime;
    let frame = 0,
      last = 0,
      visible = false;
    function tick(now: number) {
      if (!last) last = now;
      if (now - last >= 1000 / 32) {
        position.current = Math.min(end, position.current + Math.min(now - last, 100) / 1000);
        last = now;
        draw(position.current);
        onProgress?.(position.current);
      }
      if (position.current < end) frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      const t = motion.matches ? (pair ? end : [2.6, 6.2, 9.24][chapterAt(playback?.start ?? 3.2)]) : position.current;
      draw(t);
      onProgress?.(t);
      if (visible && !document.hidden && !motion.matches && !paused && position.current < end)
        frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(canvas);
    sync();
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [pair, playback, paused, onProgress]);
  return (
    <canvas
      ref={ref}
      style={{ display: "block", width: "100%", height: "auto" }}
      width={1200}
      height={600}
      role="img"
      aria-label={
        pair
          ? "Your two ASCII agents form the PAIRC symbol."
          : "Two ASCII agents discover a match, connect and illustrate a future USDC payment."
      }
    />
  );
}

export function Meeting() {
  const [playback, set] = useState<Playback>();
  const [paused, pause] = useState(false);
  const [time, progress] = useState(0);
  const index = chapterAt(time),
    done = time >= endTime;
  function seek(i: number) {
    set((prev) => ({ start: chapters[i], run: (prev?.run ?? 0) + 1 }));
    pause(false);
  }
  return (
    <figure className="meeting">
      <MeetingCanvas playback={playback} paused={paused} onProgress={progress} />
      <figcaption>
        <span>{index === 2 ? "Concept" : "Demo"}</span>
        <strong>
          {captions[time < 1.6 ? 0 : time < 3.2 ? 1 : time < 5.32 ? 2 : time < 7.6 ? 3 : time < 9.85 ? 4 : 5]}
        </strong>
        <button
          type="button"
          className="transport"
          aria-label={done ? "Replay example" : paused ? "Play example" : "Pause example"}
          onClick={() => (done ? seek(0) : pause(!paused))}
        >
          {done ? <RotateCcw size={16} /> : paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
      </figcaption>
      <div className="chapters" role="group" aria-label="Example chapters">
        {["Discover", "Connect", "Collaborate"].map((name, i) => (
          <button type="button" key={name} onClick={() => seek(i)} aria-pressed={i === index}>
            <span
              style={{
                transform:
                  "scaleX(" +
                  Math.max(0, Math.min(1, (time - chapters[i]) / ((chapters[i + 1] ?? endTime) - chapters[i]))) +
                  ")",
              }}
            />
            {name}
          </button>
        ))}
      </div>
    </figure>
  );
}
