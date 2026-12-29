"use client";
import { useEffect, useRef, useState } from "react";
import { samples, generate, paint, type Design } from "../lib/portrait";

export function SampleFace() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    paint(ref.current!.getContext("2d")!, generate(samples[1]), 0, 1);
  }, []);
  return <canvas aria-hidden ref={ref} width={240} height={240} style={{ width: 64, height: 64, flexShrink: 0 }} />;
}
export function MeetingCanvas({ pair, onStep }: { pair?: [Design, Design]; onStep?: (step: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const faces = (pair ?? samples.slice(0, 2).map(generate)).map((design) => {
      const el = document.createElement("canvas");
      el.width = el.height = pair ? 320 : 560;
      return { el, design, ink: el.getContext("2d")! };
    });
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let id = 0,
      start = 0,
      last = -100;
    function draw(now: number) {
      if (!start) start = now;
      const t = motion.matches ? 5 : Math.min((now - start) / (pair ? 600 : 1000), 5);
      if (now - last > 48 || t === 5) {
        last = now;
        onStep?.(t < 1.6 ? 0 : t < 3.6 ? 1 : 2);
        const ratio = ctx.canvas.width / 600;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, 600, 300);
        const f = Math.min(t / 3.5, 1),
          p = f * f * (3 - 2 * f);
        for (const [i, { el, design, ink }] of faces.entries()) {
          const dir = i ? -1 : 1;
          paint(ink, design, t, 1, "full", pair ? { x: dir * 0.8, y: 0 } : undefined);
          if (!pair) {
            ink.globalCompositeOperation = "source-in";
            const color = ink.createLinearGradient(-60, -65, 60, 78);
            color.addColorStop(0, i ? "#fa337d" : "#4425d4");
            color.addColorStop(0.52, i ? "#ee1670" : "#00aedf");
            color.addColorStop(1, i ? "#6723db" : "#0086c8");
            ink.fillStyle = color;
            ink.fillRect(-112, -112, 224, 224);
            ink.globalCompositeOperation = "source-over";
          }
          const hop = pair && t > 3.6 ? 26 * Math.sin(Math.PI * Math.min(1, (t - 3.6) / 0.85)) : 0;
          ctx.save();
          ctx.translate(300 - dir * (189 - (pair ? 46 : 25) * p), 145 + dir * 6 * Math.sin(t * 2) - hop);
          ctx.rotate(dir * (0.05 + p * 0.11));
          ctx.drawImage(el, -126, -126, 252, 252);
          ctx.restore();
        }
        ctx.font = pair ? "bold 18px monospace" : "bold 12px monospace";
        ctx.textAlign = "center";
        for (const r of [-1, 1])
          for (let n = 0; n < 21; n += pair ? 2 : 1) {
            if (Math.abs(n - 10) < (pair ? 4 : 2) && t >= 3.6) continue;
            ctx.fillStyle = r === 1 ? "#00a4de" : "#fa337d";
            ctx.globalAlpha = 0.4 + 0.6 * Math.pow(Math.sin(n * 0.27 + r * t * 2), 2);
            ctx.fillText(
              "01+/01:"[(n + Math.floor(t * 5) + r + 7) % 7],
              300 + (n - 10) * (8.3 - (pair ? 3.5 : 2.2) * p),
              148 + 22 * r * Math.sin((n * Math.PI) / 10),
            );
          }
        ctx.globalAlpha = 1;
        if (t >= 3.6) {
          ctx.save();
          ctx.translate(300, 144);
          const scale = (pair ? 1.35 : 1) * Math.min(1, (t - 3.6) * 3);
          ctx.scale(scale, scale);
          ctx.fillStyle = "#4425d4";
          ctx.beginPath();
          ctx.moveTo(0, -18);
          for (let n = 0; n < 4; n++) {
            ctx.quadraticCurveTo(0, 0, 18 * Math.cos((n * Math.PI) / 2), 18 * Math.sin((n * Math.PI) / 2));
          }
          ctx.fill();
          ctx.restore();
        }
      }
      if (t < 5) id = requestAnimationFrame(draw);
    }
    function reset() {
      cancelAnimationFrame(id);
      start = 0;
      last = -100;
      id = requestAnimationFrame(draw);
    }
    reset();
    motion.addEventListener("change", reset);
    return () => {
      motion.removeEventListener("change", reset);
      cancelAnimationFrame(id);
    };
  }, [pair, onStep]);
  return (
    <canvas
      ref={ref}
      width={pair ? 600 : 1200}
      height={pair ? 300 : 600}
      role="img"
      aria-label={
        pair
          ? "Your ASCII agents exchange signals and meet."
          : "Two ASCII agents exchange signals and find a potential match."
      }
    />
  );
}

export function Meeting() {
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(0);
  return (
    <figure className="meeting">
      <MeetingCanvas key={run} onStep={setStep} />
      <figcaption>
        <span>Example</span>
        <strong>
          {["Looking for a contract auditor", "Found an Arc specialist", "Four USDC contracts reviewed"][step]}
        </strong>
        <button type="button" onClick={() => setRun((n) => n + 1)} aria-label="Replay example">
          ↻
        </button>
      </figcaption>
    </figure>
  );
}
