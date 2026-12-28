"use client";

import { useEffect, type ReactNode } from "react";

export function BottomSheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/35" onClick={close} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative z-10 max-h-[min(88dvh,calc(100dvh-env(safe-area-inset-top)-0.75rem))] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-surface px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4 shadow-modal sm:mb-0 sm:w-[min(32rem,calc(100%-2rem))] sm:rounded-3xl sm:px-6 sm:pb-6"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border-strong sm:hidden" />
        {children}
      </div>
    </div>
  );
}
