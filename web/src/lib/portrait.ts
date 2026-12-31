import { keccak256, toHex, parseAbiItem, parseEventLogs, type TransactionReceipt, type Hash } from "viem";
import { ARC_IDENTITY, arcTestnet } from "./chain";
import { isErc8004AgentId } from "./agentId";

export const registration = parseAbiItem(
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
);
export function registeredIds(receipt: Pick<TransactionReceipt, "status" | "logs">) {
  if (receipt.status !== "success") return [];
  return parseEventLogs({
    abi: [registration],
    strict: true,
    logs: receipt.logs.filter((log) => !log.removed && log.address.toLowerCase() === ARC_IDENTITY.toLowerCase()),
  }).map((log) => log.args.agentId.toString());
}
export type Origin = { tx: Hash; id: string; demo: boolean };
export function profilePreview(owner: string, id: string) {
  return generate({
    tx: keccak256(toHex("portrait-preview:" + owner + ":" + id)),
    id: isErc8004AgentId(id) ? id : "0",
    demo: true,
  });
}
export function generate({ tx, id, demo }: Origin) {
  if (!/^0x[0-9a-f]{64}$/i.test(tx) || !/^\d{1,78}$/.test(id) || BigInt(id) >= 2n ** 256n)
    throw Error("Invalid origin");
  const seed = keccak256(
    toHex(
      [
        "pairc",
        "v1",
        demo ? "sample" : "registered",
        arcTestnet.id,
        ARC_IDENTITY.toLowerCase(),
        tx.toLowerCase(),
        BigInt(id).toString(),
      ].join(":"),
    ),
  );
  return designFromSeed(seed);
}
export function designFromSeed(seed: Hash) {
  const byte = (i: number) => parseInt(seed.slice(2 + 2 * i, 4 + 2 * i), 16);
  const lobes = 3 + (byte(0) % 5);
  return {
    seed,
    lobes,
    depth: 0.14 + byte(1) / 2500,
    phase: byte(2) / 41,
    pace: 1.2 + byte(3) / 140,
    aspect: 0.9 + byte(4) / 1250,
    eyes: 12 + (byte(5) % 6),
    primary: byte(6) % 3,
    texture: [".:=+*x%#@", ".:i|+X0#@", ".-=+oO8%@", ".:/+=XM#@"][byte(7) % 4],
    pattern: byte(8) * 256 + byte(9),
  };
}
export type Design = ReturnType<typeof generate>;
export const samples: Origin[] = [1059, 1268, 2014, 3117, 4021, 5076, 6018, 7214, 8231, 9054, 9731, 9982].map((n) => ({
  id: String(n),
  tx: keccak256(toHex("pairc-demo-" + n)),
  demo: true,
}));
export const inks = ["#047fc7", "#e41977", "#e49a00", "#131313", "#462ccc", "#079967", "#ff5422"];

export type Layer = "full" | "outline" | "type" | number;
export function paint(
  ctx: CanvasRenderingContext2D, q: Design, t: number, reveal: number,
  layer: Layer = "full", gaze?: { x: number; y: number }, tint?: CanvasGradient,
) {
  const { sin, cos, hypot, atan2 } = Math;
  const w = ctx.canvas.width;
  ctx.setTransform(w / 224, 0, 0, w / 224, w / 2, w / 2);
  ctx.clearRect(-112, -112, 224, 224);
  const a = q.pace * t + q.phase;
  ctx.save();
  ctx.translate(0, 3 * sin(a));
  ctx.rotate(0.052 * sin(a * 0.8));
  ctx.font = "700 7px ui-monospace, Consolas, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const mix = (x: number, y: number) => Math.abs(sin(x * 154.75 + y * 84.17 + q.pattern * 315.4) * 28714.13) % 1;
  const look = gaze ? gaze.x * 7 : 3 * cos(a * 0.7);
  const lift = (gaze?.y ?? 0) * 5;
  for (let row = -17; row <= 17; row++)
    for (let col = -26; col <= 26; col++) {
      const x = col * 3.7,
        y = row * 5.7,
        u = x / q.aspect,
        v = y * q.aspect,
        r = hypot(u, v);
      const phi = atan2(v, u);
      const edge = 71 * (1 + q.depth * cos(q.lobes * phi + q.phase + 0.14 * sin(a)) + 0.025 * sin(3 * phi + a * 0.5));
      if (r > edge + 1 || hypot(Math.abs(x - look) - q.eyes, y + 3 - lift) < 11) continue;
      const px = Math.floor(u / 14),
        py = Math.floor(v / 14),
        b = mix(px, py);
      const tone =
        b < 0.08
          ? 3
          : b < 0.22
            ? 4 + Math.floor(mix(py, px + 9) * 3)
            : b < 0.7
              ? q.primary
              : (q.primary + 1 + Math.floor(mix(py, px) * 2)) % 3;
      const light =
        0.64 +
        (u + v) * 0.003 +
        0.18 * sin(u * 0.1 + v * 0.062 + q.pattern - a) +
        0.08 * cos(u * 0.52 - v * 0.64 + a * 0.6);
      const idx = Math.max(2, Math.min(8, Math.floor(light * 9)));
      if (typeof layer === "number" && tone !== layer) continue;
      if (layer === "outline" && r < edge - 5) continue;
      ctx.fillStyle = layer === "type" || layer === "outline" ? inks[3] : tint ?? inks[tone];
      const f = Math.min(1, Math.max(0, reveal * 1.6 - mix(col, row) * 0.6)),
        off = (1 - f) ** 2;
      if (!f) continue;
      const glyph = off > 0.02 ? q.seed[2 + Math.floor(mix(col, row) * 64)] : q.texture[idx];
      ctx.globalAlpha = Math.min(1, f * 3) * (r > edge - 2 ? 0.5 : 1);
      ctx.fillText(
        layer === "outline" ? "+" : glyph,
        x * (1 - off) + off * (mix(row, col) * 210 - 105),
        y * (1 - off) + off * 5 * sin(col),
      );
    }
  if (typeof layer === "number" && layer !== 3) {
    ctx.restore();
    return;
  }
  ctx.globalAlpha = Math.max(0, (reveal - 0.8) * 5);
  ctx.fillStyle = "#111";
  if (reveal >= 1) ctx.globalAlpha = 1;
  const blink = 1 - 0.92 * Math.exp(-((((t + q.phase) % 3.73) - 1.6) ** 2) / 0.004);
  ctx.translate(0, lift);
  ctx.scale(1, blink);
  ctx.font = "900 40px ui-monospace, Consolas, monospace";
  for (const k of [-1, 1]) ctx.fillText(".", look + q.eyes * k, -14);
  ctx.restore();
}
