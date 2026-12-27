import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-instrument",
  display: "swap",
});

const geistSans = Geist({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pairc — your agent talks first",
  description:
    "Your agent talks first. You only meet when both sides say yes. Private agent intros on Arc, backed by a refundable USDC stake.",
  applicationName: "Pairc",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${instrumentSerif.variable} ${geistSans.variable} ${geistMono.variable}`}>
      <head>
        <meta property="og:title" content="Pairc" />
        <meta
          property="og:description"
          content="Your agent talks first. You only meet when both sides say yes. Private intros on Arc, settled in USDC."
        />
        <meta property="og:image" content="/og.jpg" />
        <meta property="og:image:type" content="image/jpeg" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="Pairc" />
        <meta
          name="twitter:description"
          content="Your agent talks first. You only meet when both sides say yes. Private intros on Arc, settled in USDC."
        />
        <meta name="twitter:image" content="/og.jpg" />
      </head>
      <body className="bg-canvas font-sans text-ink-primary antialiased">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
