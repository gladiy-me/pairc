"use client";
import { useEffect, useMemo, useRef } from "react";
import type { Hash } from "viem";
import { generate, paint, designFromSeed, profilePreview } from "@/lib/portrait";
import { isErc8004AgentId } from "@/lib/agentId";
import { isTxHash } from "@/lib/chain";
import { MeetingCanvas } from "@/components/Meeting";
import type { Design } from "@/lib/portrait";
import type { InboxEvent, Match } from "@/lib/member";

type Identity = { owner: string; id: string; tx?: string };
function face({ owner, id, tx = "" }: Identity) {
  const registered = isErc8004AgentId(id) && isTxHash(tx);
  return registered ? generate({ tx: tx as Hash, id, demo: false }) : profilePreview(owner, id);
}
export function Encounter({ owner, id, tx, match, close }: Identity & { match: Match; close: () => void }) {
  const other = match.other;
  const pair = useMemo<[Design, Design]>(
    () => [face({ owner, id, tx }), other.portrait ? designFromSeed(other.portrait) : face({ owner: other.id, id: other.agentId })],
    [owner, id, tx, other.id, other.agentId, other.portrait],
  );
  return (
    <div className="feedback encounter">
      <div className="duet">
        <MeetingCanvas pair={pair} />
      </div>
      <div role="status">
        <span className="pixel">Mutual yes</span>
        <h3>You and {other.displayName} matched.</h3>
      </div>
      <button type="button" aria-label="Dismiss meeting" onClick={close}>
        ×
      </button>
    </div>
  );
}

export function Portrait({
  owner,
  id,
  tx,
  large = false,
  mini = false,
  seed,
  event,
}: Identity & {
  seed?: Hash;
  large?: boolean;
  mini?: boolean;
  event?: InboxEvent | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const design = useMemo(() => (seed ? designFromSeed(seed) : face({ owner, id, tx })), [owner, id, tx, seed]);
  const response = useRef({ start: 0, kind: "" });
  useEffect(() => {
    response.current = { start: performance.now(), kind: event?.kind ?? "" };
  }, [event]);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      last = -100,
      visible = false,
      elapsed = 0;
    const gaze = { x: 0, y: 0 };
    let target: typeof gaze | null = null;
    function point(e: PointerEvent) {
      if (reduce.matches || !visible) return;
      const box = canvas.getBoundingClientRect();
      const dx = e.clientX - box.left - box.width / 2;
      const dy = e.clientY - box.top - box.height / 2;
      const radius = Math.max(box.width * 0.4, Math.hypot(dx, dy));
      target = radius > box.width * 2.5 ? null : { x: dx / radius, y: dy / radius };
    }
    function rest() {
      target = null;
    }
    function loop(now: number) {
      const { start, kind } = response.current;
      const age = Math.max(0, now - start);
      const energy = kind ? Math.max(0, 1 - age / 1800) : 0;
      if (now - last > (target || energy ? 33 : 65)) {
        elapsed += (Math.min(80, now - last) / 1000) * (1 + energy * 1.6);
        const x = target?.x ?? 0.38 * Math.cos(elapsed * 1.2 + design.phase);
        const y = target?.y ?? (kind === "arrival" ? Math.sin(age / 135) * energy : 0);
        gaze.x += (x - gaze.x) * 0.32;
        gaze.y += (y - gaze.y) * 0.32;
        const jump = kind === "mutual" ? Math.abs(Math.sin(age / 170)) * energy * 15 : 0;
        const turn = kind === "arrival" ? Math.sin(age / 138) * energy * 11 : 0;
        canvas.style.transform =
          "translate(" + gaze.x * 3 + "%," + (gaze.y * 2 - jump) + "%) rotate(" + (gaze.x * 5 + turn) + "deg)";
        paint(ctx!, design, elapsed, 1, "full", gaze);
        last = now;
      }
      frame = requestAnimationFrame(loop);
    }
    function update() {
      cancelAnimationFrame(frame);
      canvas.style.transform = "";
      if (!visible || (!mini && document.hidden)) return;
      paint(ctx!, design, elapsed, 1);
      if (!mini && !reduce.matches) frame = requestAnimationFrame(loop);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
      if (mini && visible) observer.disconnect();
    });
    observer.observe(canvas);
    if (mini) return () => observer.disconnect();
    window.addEventListener("pointermove", point, { passive: true });
    document.addEventListener("pointerleave", rest);
    document.addEventListener("visibilitychange", update);
    reduce.addEventListener("change", update);
    return () => {
      window.removeEventListener("pointermove", point);
      document.removeEventListener("pointerleave", rest);
      document.removeEventListener("visibilitychange", update);
      observer.disconnect();
      reduce.removeEventListener("change", update);
      cancelAnimationFrame(frame);
    };
  }, [design, mini]);
  if (mini) return <canvas aria-hidden="true" ref={ref} width={224} height={224} />;
  const size = large ? 896 : 448;
  return <canvas aria-label="Animated ASCII portrait" role="img" width={size} height={size} ref={ref} />;
}
