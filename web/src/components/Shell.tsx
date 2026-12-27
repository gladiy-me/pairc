"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { useLocale } from "./LocaleProvider";

export function Shell({ children }: { children: React.ReactNode }) {
  const { t, toggle, locale } = useLocale();
  const pathname = usePathname();
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const [walletMissing, setWalletMissing] = useState(false);

  function onConnect() {
    const injected = typeof window !== "undefined" && "ethereum" in window;
    if (!injected || !connectors[0]) {
      setWalletMissing(true);
      return;
    }
    setWalletMissing(false);
    connect({ connector: connectors[0] });
  }

  const links = [
    ["/", t.navStart],
    ["/inbox", t.navInbox],
    ["/bounties", t.navBounty],
    ["/reputation", t.navRep],
    ["/agent", t.navAgent],
  ] as const;

  return (
    <div className="min-h-screen bg-[#070b12] text-[#e8eef8]">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#070b12]/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="text-lg font-semibold tracking-tight">
            Pairc
          </Link>
          <nav className="hidden items-center gap-1 md:flex">
            {links.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={`rounded-full px-3 py-1.5 text-sm ${pathname === href ? "bg-white/10 text-white" : "text-white/70 hover:text-white"}`}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggle}
              className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-white/80"
              aria-label="language"
            >
              {locale === "ru" ? "EN" : "RU"}
            </button>
            {isConnected ? (
              <button
                type="button"
                onClick={() => disconnect()}
                className="rounded-full bg-[#3d8bfd] px-3 py-1.5 text-xs font-medium text-white"
              >
                {address?.slice(0, 6)}…{address?.slice(-4)}
              </button>
            ) : (
              <button
                type="button"
                disabled={isPending}
                onClick={onConnect}
                className="rounded-full bg-[#3d8bfd] px-3 py-1.5 text-xs font-medium text-white"
              >
                {t.connect}
              </button>
            )}
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl flex-wrap gap-1 px-4 pb-3 md:hidden">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className={`rounded-full px-3 py-1.5 text-sm ${pathname === href ? "bg-white/10" : "text-white/70"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        {walletMissing ? <p className="px-4 pb-3 text-center text-xs text-amber-100">{t.noWallet}</p> : null}
      </header>
      <div className="border-b border-amber-400/20 bg-amber-400/10 px-4 py-2 text-center text-xs text-amber-100">
        {t.demoBanner}
      </div>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
    </div>
  );
}
