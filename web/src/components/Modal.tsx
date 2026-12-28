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
      className="m-auto max-h-[min(85dvh,calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1.5rem))] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-xl bg-surface text-ink-primary shadow-modal backdrop:bg-black/40"
    >
      {children}
    </dialog>
  );
}
