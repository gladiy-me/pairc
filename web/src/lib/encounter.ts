import { generate, paint, samples, type Design } from "./portrait";

const blue = "#00b6ea",
  pink = "#fa337d",
  violet = "#4425d4";
const { sin, cos, PI } = Math;
const tau = 2 * PI;
type Ink = CanvasRenderingContext2D;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function ease(x: number) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}
const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
const noise = (i: number) => Math.abs(sin(i * 42.73 + 5.7) * 147.23) % 1;

function mark(c: Ink, p: number, glow: number) {
  c.save();
  c.transform(1, 0, -Math.tan((19 * PI) / 180), 1, 0, 0);
  const d = 17.5 + (1 - p) * 42;
  function half(x: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x - 28.5, -44, 57, 88, 28.5);
    c.fill();
  }
  half(-d, blue);
  half(d, pink);
  const alpha = c.globalAlpha;
  c.globalAlpha = alpha * glow;
  half(d, "#793aec");
  half(-d, "#5430e0");
  c.globalAlpha = alpha;
  c.clip();
  half(d, violet);
  c.restore();
}
function circle(c: Ink, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
}
function coin(c: Ink) {
  c.save();
  c.fillStyle = "#2775ca";
  circle(c, 0, 0, 22);
  c.fill();
  c.lineWidth = 1.8;
  c.strokeStyle = "#fff";
  c.lineCap = "round";
  for (const k of [0, PI]) {
    c.beginPath();
    c.arc(0, 0, 15, k - 1.08, k + 1.08);
    c.stroke();
  }
  c.font = "bold 23px Arial";
  c.fillStyle = "#fff";
  c.fillText("$", 0, 1);
  c.restore();
}
function burst(c: Ink, t: number, x = 0, y = 0) {
  if (t <= 0 || t >= 1) return;
  c.save();
  for (let i = 0; i < 36; i++) {
    const a = i * 2.39996,
      r = (45 + noise(i) * 56) * (1 - (1 - t) ** 3);
    c.globalAlpha = sin(PI * t) ** 0.65;
    c.fillStyle = [blue, violet, pink][i % 3];
    c.font = "bold " + (7 + 7 * noise(i + 31)) + "px monospace";
    c.fillText(["+", "✦", "·", "×", ".", ":"][i % 6], x + cos(a) * r, y + sin(a) * r);
  }
  c.restore();
}
export const chapters = [0, 3.2, 7.6];
export const endTime = 12.4;
export const chapterAt = (s: number) => (s < chapters[1] ? 0 : s < chapters[2] ? 1 : 2);

// A single score in seconds drives the landing page, actual matches and exported previews.
export function makeEncounter(c: Ink, pair?: [Design, Design]) {
  const faces = (pair ?? samples.slice(0, 2).map(generate)).map((design, i) => {
    const el = document.createElement("canvas");
    el.width = el.height = 480;
    const ink = el.getContext("2d")!;
    const color = ink.createLinearGradient(-63, -70, 67, 84);
    color.addColorStop(0, i ? "#ff7850" : "#4833ed");
    color.addColorStop(0.52, i ? pink : blue);
    color.addColorStop(1, i ? "#af14a2" : "#1562ce");
    return { design, el, ink, color };
  });
  return (time: number) => {
    const t = pair ? time + 2.6 : time;
    const approach = ramp(t, 2.4, 5.3),
      split = ramp(t, 7.6, 8.5),
      pay = ramp(t, 9.85, 11.12);
    const seal = ramp(t, 4.52, 5.32),
      flash = Math.max(0, t - 5.32);
    const home = ramp(t, 11.1, 12.35);
    const distance = 194 - 45 * approach + 32 * split - 32 * home;
    const ratio = c.canvas.width / 600;
    c.setTransform(ratio, 0, 0, ratio, 300 * ratio, 150 * ratio);
    c.clearRect(-300, -150, 600, 300);
    c.textAlign = "center";
    c.textBaseline = "middle";
    // A sparse field of possible candidates collapses into the two matching signals.
    if (t < 3.6) {
      for (let i = 0; i < 58; i++) {
        const x = noise(i) * 566 - 283,
          y = noise(i + 73) * 226 - 113;
        c.globalAlpha = (1 - ramp(t, 1.9, 3.6)) * (0.15 + 0.36 * (0.5 + 0.5 * cos(t * 3 + i)));
        c.fillStyle = x < 0 ? "#098aca" : "#f62775";
        c.font = "12px monospace";
        c.fillText(i % 4 ? "+" : "✧", x, y + sin(i + t) * 3);
      }
      for (let k = 0; k < 3; k++) {
        const u = (t / 2.5 + k / 3) % 1;
        c.globalAlpha = 0.35 * (1 - u) * (1 - ramp(t, 1.8, 3.6));
        c.strokeStyle = violet;
        c.setLineDash([1.5, 5]);
        circle(c, 0, 0, 15 + u * 151);
        c.stroke();
      }
      c.setLineDash([]);
      c.globalAlpha = 1;
    }
    for (const [i, { design, el, ink, color }] of faces.entries()) {
      const d = i ? -1 : 1,
        x = -d * distance;
      const jump = sin(PI * clamp((flash - i * 0.072) / 0.72)) * 16 + sin(PI * clamp((t - 11 - i * 0.1) / 0.65)) * 9;
      const y = 4 * sin(t * 2 + i * 2) - jump;
      const focus = approach - split + home;
      const size = 230 - 10 * focus + 4 * sin(t * 2 + i);
      paint(
        ink,
        design,
        t,
        1,
        "full",
        { x: d * (0.72 + 0.2 * cos(t * 2)), y: sin(t * 3) * 0.25 },
        pair ? undefined : color,
      );
      for (let n = -10; n <= 10; n++)
        for (let row = -2; row <= 2; row++) {
          const a = 1 - (n / 11) ** 2 - (row / 2.6) ** 2;
          if (a <= 0) continue;
          c.globalAlpha = 0.32 * a * (1 - jump / 30);
          c.fillStyle = "#71668b";
          circle(c, x + n * 5 + (row % 2) * 2, 106 + row * 3.4, 0.95);
          c.fill();
        }
      c.globalAlpha = 1;
      c.save();
      c.translate(x, y - 5);
      c.rotate(d * (0.06 + 0.09 * focus - 0.009 * jump) + 0.035 * sin(t * 2));
      c.drawImage(el, -size / 2, -size / 2, size, size);
      c.restore();
    }
    // Opposite travelling waves curl into the two slanted halves of the PAIRC mark.
    for (const dir of [-1, 1]) {
      for (let n = 0; n < 26; n++) {
        const u = (n / 26 + t * 0.36) % 1,
          a = sin(PI * u);
        const x = dir * (2 * u - 1) * (distance - 68),
          y = dir * (25 + 6 * sin(2 * t)) * sin(PI * u) * (0.8 + 0.32 * sin(tau * u + t * 2)) - 5;
        const spiral = n * 2.4 + t * 2.6;
        const p = ramp(t, 3.65 + noise(n) * 0.55, 5.17);
        c.fillStyle = dir === 1 ? "#009dd7" : pink;
        c.font = "bold " + (9 + noise(n + 4) * 5) + "px monospace";
        c.globalAlpha = (0.28 + 0.72 * a) * (1 - ramp(t, 4.6, 5.25));
        c.fillText(
          "01/:+=*"[Math.floor(t * 4 + n * 2) % 7],
          mix(x, dir * 12 + cos(spiral) * 13, p),
          mix(y, sin(spiral) * 23, p),
        );
      }
    }
    c.globalAlpha = 1;
    if (seal > 0) {
      c.save();
      c.translate(0, -5);
      const pop = sin(flash * 14) * Math.exp(-flash * 5) * 0.24;
      const scale = seal * (0.64 + pop - 0.23 * split + 0.23 * home);
      c.scale(scale, scale);
      c.globalAlpha = 1 - ramp(t, 7.6, 8.35) + home;
      mark(c, ramp(t, 4.68, 5.32), ramp(t, 5.08, 5.4) * (1 - ramp(t, 5.71, 6.42)));
      c.restore();
      burst(c, flash / 1.26, 0, -5);
      if (t > 5.34 && t < 6.45) {
        c.globalAlpha = (1 - flash / 1.14) ** 2;
        c.strokeStyle = violet;
        circle(c, 0, -5, 30 + flash * 60);
        c.stroke();
        c.globalAlpha = 1;
      }
    }
    if (t >= 7.6 && t < 11.85) {
      const fund = ramp(t, 7.68, 8.77);
      const x = -107 * (1 - fund) + 107 * pay;
      c.save();
      c.globalAlpha = ramp(t, 7.62, 7.99) * (1 - ramp(t, 10.96, 11.25));
      c.translate(x, -5 - 43 * sin(PI * (fund + pay)));
      c.scale(1 - 0.48 * sin(PI * (fund + pay)) ** 2, 1);
      coin(c);
      c.restore();
      const lock = ramp(t, 8.53, 8.87) * (1 - ramp(t, 9.62, 9.95));
      if (lock > 0) {
        c.save();
        c.globalAlpha = lock;
        c.strokeStyle = violet;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(0, -31, 10, PI, 2 * PI);
        c.stroke();
        c.beginPath();
        c.roundRect(-29, -32, 58, 54, 10);
        c.stroke();
        c.restore();
      }
      burst(c, (t - 11) / 0.85, 101, 0);
    }
  };
}
