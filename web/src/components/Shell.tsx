"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { PairLogo } from "./PairLogo";
import { WalletButton } from "./WalletButton";

const links = [
  ["/agent", "Agent"],
  ["/agents", "Portraits"],
  ["/bounties", "Rewards"],
  ["/genesis", "Genesis"],
  ["/me", "Me"],
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-canvas text-ink-primary">
        <header className="sticky top-0 z-20 bg-canvas/90 pt-[env(safe-area-inset-top)] backdrop-blur">
          <div className="mx-auto flex min-h-16 max-w-[1080px] items-center justify-between gap-3 px-4 sm:px-8">
            <Link href="/" className="flex min-h-12 shrink-0 items-center">
              <PairLogo size={28} />
            </Link>
            <nav className="hidden items-center gap-1 lg:flex">
              {links.map(([href, label]) => {
                const active =
                  href === "/agent"
                    ? pathname === "/" || (pathname === "/agent" || pathname.startsWith("/agent/")) || pathname.startsWith("/inbox") || pathname.startsWith("/onboarding")
                    : href === "/bounties"
                      ? pathname.startsWith("/bounties")
                      : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`inline-flex min-h-12 items-center rounded-full px-4 text-[13px] leading-[1.55] ${active ? "bg-surface text-ink-primary shadow-card" : "text-ink-secondary"}`}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
            {pathname === "/onboarding" ? <span className="font-mono text-xs text-ink-muted">Arc Testnet</span> : <WalletButton />}
          </div>
        </header>
        <main className="mx-auto max-w-[1080px] px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-8 lg:pb-12">{children}</main>
        <footer className="border-t border-border-subtle pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0">
          <div className="mx-auto flex max-w-[1080px] flex-col gap-3 px-4 py-8 text-[13px] text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex items-center gap-2 text-ink-primary">
              <PairLogo size={22} animate={false} />
              <span>Pairc runs on Arc Testnet.</span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <Link href="/how-it-works" className="inline-flex min-h-12 items-center hover:text-ink-primary">
                How it works on Arc
              </Link>
              <Link href="/escrow" className="inline-flex min-h-12 items-center hover:text-ink-primary">
                Escrow
              </Link>
              <Link href="/reputation" className="inline-flex min-h-12 items-center hover:text-ink-primary">
                Reputation
              </Link>
              <a href="https://faucet.circle.com" className="inline-flex min-h-12 items-center hover:text-ink-primary">
                Arc Testnet Faucet
              </a>
              <a
                href="https://explorer.testnet.arc.io/address/0x8004A818BFB912233c491871b3d84c89A494BD9e"
                className="inline-flex min-h-12 items-center hover:text-ink-primary"
              >
                Registry
              </a>
            </div>
          </div>
        </footer>
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border-subtle bg-canvas pb-[env(safe-area-inset-bottom)] lg:hidden">
          <div className="grid grid-cols-5">
            {links.map(([href, label]) => {
              const active =
                href === "/agent"
                  ? pathname === "/" || (pathname === "/agent" || pathname.startsWith("/agent/")) || pathname.startsWith("/inbox")
                  : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex min-h-12 items-center justify-center px-0.5 text-center text-[12px] leading-[1.55] ${active ? "text-ink-primary" : "text-ink-muted"}`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </MotionConfig>
  );
}
