"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { copy, type Locale } from "@/lib/i18n";

const LocaleContext = createContext<{
  locale: Locale;
  t: (typeof copy)[Locale];
  toggle: () => void;
} | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>("ru");

  useEffect(() => {
    const saved = window.localStorage.getItem("pairc.locale");
    if (saved === "en" || saved === "ru") setLocale(saved);
  }, []);

  const value = useMemo(
    () => ({
      locale,
      t: copy[locale],
      toggle: () => {
        setLocale((prev) => {
          const next = prev === "ru" ? "en" : "ru";
          window.localStorage.setItem("pairc.locale", next);
          return next;
        });
      },
    }),
    [locale],
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("locale");
  return ctx;
}
