import { defineChain } from "viem";

export const arcTestnet = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.arc.io"] },
  },
  blockExplorers: {
    default: { name: "Arc Explorer", url: "https://explorer.testnet.arc.io" },
  },
});

export const ARC_USDC = "0x3600000000000000000000000000000000000000" as const;
export const ARC_IDENTITY = "0x8004A818BFB912233c491871b3d84c89A494BD9e" as const;
export const ARC_REPUTATION = "0x8004B663056A597Dffe9eCcC1965A193B7388713" as const;
