"use client";

import { createContext, useContext, type ReactNode } from "react";
import { copy } from "@/lib/i18n";

const CopyContext = createContext(copy);

export function LocaleProvider({ children }: { children: ReactNode }) {
  return <CopyContext.Provider value={copy}>{children}</CopyContext.Provider>;
}

export function useCopy() {
  return useContext(CopyContext);
}
