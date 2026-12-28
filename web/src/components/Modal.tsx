"use client";
import { useEffect, useRef, type ReactNode } from "react";

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className="mt-auto mb-0 max-h-[min(88dvh,calc(100dvh-env(safe-area-inset-top)-0.75rem))] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-3xl bg-surface text-ink-primary shadow-modal backdrop:bg-black/40 sm:m-auto sm:w-[calc(100%-1.5rem)] sm:rounded-3xl"
    >
      {children}
    </dialog>
  );
}
