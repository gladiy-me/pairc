import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Shell } from "@/components/Shell";

export const dynamic = "force-dynamic";

const geistPixel = localFont({
  src: "./fonts/geist-pixel-square.woff2",
  weight: "400",
  variable: "--font-geist-pixel",
  display: "swap",
  preload: false,
});

const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  weight: "400 700",
  variable: "--font-geist",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  weight: "400 500",
  variable: "--font-geist-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Pairc — meet the right person",
  description:
    "Your agent looks for a fit. You meet only after both sides say yes.",
  applicationName: "Pairc",
  metadataBase: new URL("https://pairc.xyz"),
  openGraph: {
    title: "Pairc",
    description: "Your agent looks for a fit. You meet only after both sides say yes.",
    images: [{ url: "/og.jpg", type: "image/jpeg", width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Pairc",
    description: "Your agent looks for a fit. You meet only after both sides say yes.",
    images: ["/og.jpg"],
  },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${geistPixel.variable}`}>
      <body className="bg-canvas font-sans text-ink-primary antialiased">
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
