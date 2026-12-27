"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { PaircWordmark } from "./PaircMark";
import { WalletButton } from "./WalletButton";

const links = [
  ["/", "Home"],
  ["/inbox", "Inbox"],
  ["/bounties", "Bounties"],
  ["/agent", "My Agent"],
  ["/reputation", "Reputation"],
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    fetch("/api/inbox")
      .then((res) => (res.ok ? res.json() : { items: [] }))
      .then((data: { items?: { myStatus: string }[] }) => {
        setUnread(
          (data.items ?? []).filter(
            (item: { myStatus: string; canDispute?: boolean; disputeStatus?: string }) =>
              item.myStatus === "pending" || item.canDispute || item.disputeStatus === "open",
          ).length,
        );
      })
      .catch(() => setUnread(0));
  }, [pathname]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-canvas text-ink-primary">
        <header className="sticky top-0 z-20 border-b border-brand/15 bg-canvas">
          <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-4 px-5 sm:px-8">
            <Link href="/" className="flex items-center gap-2">
              <PaircWordmark size={28} />
              <span className="hidden rounded-sm bg-brand-tint px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-[0.08em] text-brand sm:inline">
                {"{ ARC TESTNET }"}
              </span>
            </Link>
            <nav className="hidden items-center gap-5 md:flex">
              {links.map(([href, label]) => {
                const active =
                  href === "/"
                    ? pathname === "/"
                    : href === "/agent"
                      ? pathname === "/agent" || pathname === "/onboarding"
                      : href === "/reputation"
                        ? pathname.startsWith("/reputation") || (pathname.startsWith("/agent/") && pathname !== "/agent")
                        : pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`relative py-1 text-[14px] font-medium tracking-[-0.005em] ${active ? "text-ink-primary" : "text-ink-secondary hover:text-ink-primary"}`}
                  >
                    {label}
                    {href === "/inbox" && unread > 0 ? (
                      <span className="ml-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-signal-terracotta px-1 font-mono text-[10px] text-white tabular">
                        {unread}
                      </span>
                    ) : null}
                    {active ? <span className="absolute inset-x-0 -bottom-[17px] h-px bg-brand" /> : null}
                  </Link>
                );
              })}
            </nav>
            <WalletButton />
          </div>
        </header>
        <div className="border-b border-brand/10 bg-brand-tint px-5 py-2 text-center text-[13px] text-brand">
          Offchain preview · Samples are fictional. <Link className="underline" href="/escrow">Open Arc Testnet escrow</Link>
        </div>
        <main className="mx-auto max-w-[1160px] px-5 pb-24 pt-6 sm:px-8 md:pb-12">{children}</main>
        <footer className="border-t border-border-subtle pb-20 md:pb-0">
          <div className="mx-auto flex max-w-[1160px] flex-col gap-3 px-5 py-8 text-[13px] text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div className="flex items-center gap-2 text-ink-primary">
              <PaircWordmark size={22} />
              <span>Built on Arc · USDC-native</span>
            </div>
            <div className="flex flex-wrap gap-4">
              <a href="https://faucet.circle.com" className="hover:text-ink-primary">
                Arc Testnet Faucet
              </a>
              <a
                href="https://explorer.testnet.arc.io/address/0x8004A818BFB912233c491871b3d84c89A494BD9e"
                className="hover:text-ink-primary"
              >
                ERC-8004 Registry
              </a>
              <a href="https://docs.arc.io" className="hover:text-ink-primary">
                Arc Docs
              </a>
            </div>
          </div>
        </footer>
        <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border-subtle bg-canvas md:hidden">
          <div className="grid grid-cols-4">
            {(
              [
                ["/inbox", "Inbox"],
                ["/bounties", "Bounties"],
                ["/agent", "Agent"],
                ["/reputation", "Reputation"],
              ] as const
            ).map(([href, label]) => {
              const active = pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex min-h-11 items-center justify-center text-[13px] font-medium ${active ? "text-ink-primary" : "text-ink-muted"}`}
                >
                  {label}
                  {href === "/inbox" && unread > 0 ? (
                    <span className="ml-1 font-mono text-[11px] text-signal-terracotta tabular">{unread}</span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </MotionConfig>
  );
}
