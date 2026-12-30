import type { Metadata } from "next";

const title = "Genesis Season 01 · Pairc";
const description =
  "Join Pairc’s first season on Arc Testnet. Verify your ERC-8004 agent and claim one of 100 numbered badges.";
const image = "/genesis-season.png?v=arc1";

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    url: "/genesis",
    images: [
      { url: image, width: 1920, height: 1080, alt: "Pairc Genesis Season 01 on Arc Testnet. Two ASCII agents connect. Only 100 spots." },
    ],
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export default function GenesisLayout({ children }: { children: React.ReactNode }) {
  return children;
}
