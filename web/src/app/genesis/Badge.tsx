"use client";
import { useEffect, useRef, useState } from "react";
import { paint, profilePreview, generate, samples } from "@/lib/portrait";
import { numberLabel } from "@/components/Genesis";

export function Badge({ number, profile }: { number?: number | null; profile?: string | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let dead = false;
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const fonts = getComputedStyle(canvas);
    const sans = fonts.getPropertyValue("--font-geist");
    const mono = fonts.getPropertyValue("--font-geist-mono");
    const pixel = fonts.getPropertyValue("--font-geist-pixel");
    const ink = "#16151a",
      violet = "#4425d4";
    function draw() {
      if (dead) return;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 640, 760);
      ctx.textAlign = "left";
      ctx.fillStyle = ink;
      ctx.font = "700 43px " + sans;
      ctx.letterSpacing = "-2px";
      ctx.fillText("pairc", 106, 78);
      ctx.letterSpacing = "0px";
      ctx.save();
      ctx.translate(68, 62);
      ctx.transform(1, 0, -0.344, 1, 0, 0);
      for (const [x, color] of [
        [-25, "#00b6ea"],
        [-6, "#fa337d"],
      ] as const) {
        ctx.beginPath();
        ctx.roundRect(x, -24, 31, 48, 15.5);
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.clip();
      ctx.beginPath();
      ctx.roundRect(-25, -24, 31, 48, 15.5);
      ctx.fillStyle = violet;
      ctx.fill();
      ctx.restore();
      ctx.font = "22px " + mono;
      ctx.textAlign = "right";
      ctx.fillText("SEASON 01", 598, 71);
      const center = 326;
      const gradient = ctx.createLinearGradient(64, 132, 576, 530);
      gradient.addColorStop(0, "#00b6ea");
      gradient.addColorStop(0.51, violet);
      gradient.addColorStop(1, "#fa337d");
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 1.15;
      const n = number || 0;
      for (let j = 0; j < 24; j++) {
        ctx.beginPath();
        for (let i = 0; i <= 600; i++) {
          const a = (i / 600) * Math.PI * 2;
          const radius =
            175 + j * 2.7 + Math.sin(a * (7 + (n % 5)) + j * 0.16 + n) * 9 + Math.cos(a * 4 - j * 0.1) * 5;
          ctx.lineTo(320 + radius * Math.cos(a), center + radius * Math.sin(a));
        }
        ctx.closePath();
        ctx.stroke();
      }
      const art = document.createElement("canvas");
      art.width = art.height = 800;
      paint(art.getContext("2d")!, profile ? profilePreview(profile, "") : generate(samples[1]), 0.6, 1);
      ctx.drawImage(art, 120, center - 200, 400, 400);
      ctx.strokeStyle = "#c8c6ce";
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.moveTo(32, 588);
      ctx.lineTo(608, 588);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = "left";
      ctx.fillStyle = ink;
      ctx.font = "600 63px " + sans;
      ctx.letterSpacing = "-3px";
      ctx.fillText("Genesis", 40, 673);
      ctx.letterSpacing = "0px";
      ctx.font = "19px " + mono;
      ctx.fillText(number ? "FOUNDING MEMBER" : "BADGE PREVIEW", 44, 718);
      ctx.fillStyle = violet;
      ctx.textAlign = "right";
      ctx.font = "68px " + pixel;
      ctx.fillText(number ? numberLabel(number) : "#—", 596, 675);
      ctx.font = "19px " + mono;
      ctx.fillText("PAIRC.XYZ", 596, 718);
      setReady(true);
    }
    Promise.all([
      document.fonts.load("700 43px " + sans),
      document.fonts.load("600 63px " + sans),
      document.fonts.load("68px " + pixel),
      document.fonts.load("22px " + mono),
    ]).then(draw, draw);
    return () => {
      dead = true;
    };
  }, [number, profile]);
  function download() {
    if (!number || !ready || !ref.current) return;
    const link = document.createElement("a");
    link.download = "Pairc-Genesis-" + numberLabel(number).slice(1) + ".png";
    link.href = ref.current.toDataURL("image/png");
    link.click();
  }
  return (
    <figure className="gen-card">
      <canvas
        ref={ref}
        width={1280}
        height={1520}
        role="img"
        aria-label={
          number ? "Your Genesis Badge " + numberLabel(number) : "Genesis Badge preview. No number assigned."
        }
      />
      {number ? (
        <button className="gen-download" type="button" disabled={!ready} onClick={download}>
          Download badge ↓
        </button>
      ) : null}
    </figure>
  );
}
