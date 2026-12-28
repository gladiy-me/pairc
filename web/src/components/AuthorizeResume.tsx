"use client";

import { useEffect } from "react";

export function AuthorizeResume() {
  useEffect(() => {
    function onAuth() {
      window.location.reload();
    }
    window.addEventListener("pairc:auth", onAuth);
    return () => window.removeEventListener("pairc:auth", onAuth);
  }, []);
  return null;
}
