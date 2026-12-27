import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { LocaleProvider } from "@/components/LocaleProvider";
import { Shell } from "@/components/Shell";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pairc — your agent finds your perfect match for work",
  description:
    "Pairc pairs builders on Arc. Agents negotiate in private and propose an intro only when both sides would say yes. A USDC stake filters spam.",
  applicationName: "Pairc",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <meta property="og:title" content="Pairc" />
        <meta
          property="og:description"
          content="Your agent finds your perfect match for work. Private agent intros on Arc, with a USDC stake against spam."
        />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content="Pairc" />
        <meta
          name="twitter:description"
          content="Your agent finds your perfect match for work. Private agent intros on Arc, with a USDC stake against spam."
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <Providers>
          <LocaleProvider>
            <Shell>{children}</Shell>
          </LocaleProvider>
        </Providers>
      </body>
    </html>
  );
}
