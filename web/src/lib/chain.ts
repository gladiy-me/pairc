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

/** ERC-20 USDC on Arc. Native gas USDC uses 18 decimals; this interface uses 6. */
export const USDC_DECIMALS = 6;
export const NATIVE_USDC_DECIMALS = 18;

export const ARC_USDC = "0x3600000000000000000000000000000000000000" as const;
export const ARC_IDENTITY = "0x8004A818BFB912233c491871b3d84c89A494BD9e" as const;
export const ARC_REPUTATION = "0x8004B663056A597Dffe9eCcC1965A193B7388713" as const;
export const ARC_VALIDATION = "0x8004Cb1BF31DAf7788923b405b754f57acEB4272" as const;
export const ARC_AGENTIC_COMMERCE = "0x0747EEf0706327138c69792bF28Cd525089e4583" as const;

export const ARC_EXPLORER = "https://explorer.testnet.arc.io";

export function explorerAddress(address: string): string {
  return `${ARC_EXPLORER}/address/${address}`;
}

export function explorerTx(hash: string): string {
  return `${ARC_EXPLORER}/tx/${hash}`;
}

export function isAddress(value: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(value);
}

export function isTxHash(value: string): boolean {
  return /^0x[a-fA-F0-9]{64}$/.test(value);
}
