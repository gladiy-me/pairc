"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Genesis } from "@/lib/genesis";

export function numberLabel(n: number) {
  return "#" + String(n).padStart(3, "0");
}

export function useGenesis() {
  const [data, setData] = useState<Genesis>();
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);
  const [version, setVersion] = useState(0);
  const request = useRef<AbortController | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    async function refresh() {
      if (document.hidden || request.current || pending.current) return;
      const controller = new AbortController();
      request.current = controller;
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch("/api/genesis", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw Error();
        const value = await res.json();
        if (request.current !== controller) return;
        setData(value);
        setError("");
      } catch {
        if (request.current === controller) {
          setData(undefined);
          setError("Could not check availability.");
        }
      } finally {
        clearTimeout(timer);
        if (request.current === controller) request.current = null;
      }
    }
    function reset() {
      request.current?.abort();
      request.current = null;
      pending.current = false;
      setJoining(false);
      setData(undefined);
      setError("");
      void refresh();
    }
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("pairc:auth", reset);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      request.current?.abort();
      request.current = null;
      window.removeEventListener("pairc:auth", reset);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [version]);

  async function join() {
    if (!data?.profile || !data.registration || !data.remaining || data.number || pending.current) return;
    pending.current = true;
    setJoining(true);
    setError("");
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch("/api/genesis", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ join: true, profile: data.profile, tx: data.registration.tx }),
        signal: controller.signal,
      });
      const result = await res.json();
      if (request.current !== controller) return;
      if (res.ok || (res.status === 409 && result.remaining === 0)) setData(result);
      else {
        setData(undefined);
        setError(
          res.status === 422
            ? "This wallet no longer owns the registered agent."
            : res.status === 401 || res.status === 409
              ? "Your session changed. Check your profile."
              : res.status === 429
                ? "Please try again in a minute."
                : "Could not confirm your spot.",
        );
      }
    } catch {
      if (request.current === controller) {
        setData(undefined);
        setError("Could not confirm your spot.");
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        pending.current = false;
        request.current = null;
        setJoining(false);
      }
    }
  }

  return { data, joining, join, error, retry: () => setVersion((n) => n + 1) };
}

export function GenesisLink() {
  const { data } = useGenesis();
  return (
    <Link href="/genesis" className="inline-flex min-h-11 items-center gap-2 text-sm text-brand hover:underline">
      <span aria-hidden="true" className="text-xl">
        ✦
      </span>
      {data?.number
        ? "Genesis Badge " + numberLabel(data.number)
        : data?.remaining === 0
          ? "Genesis · Season full"
          : data
            ? "Genesis · " + data.remaining + (data.remaining === 1 ? " spot left" : " spots left")
            : "Genesis Season"}
      <span aria-hidden="true">↗</span>
    </Link>
  );
}
