import { USDC_DECIMALS } from "./chain";

export { USDC_DECIMALS };

/** Format a human USDC amount. ERC-20 inputs must already be scaled with 6 decimals. */
export function formatUsdc(amount: string | number): string {
  const value = String(amount);
  if (!/^\d+(\.\d{1,18})?$/.test(value)) return value + " USDC";
  const [whole, fraction = ""] = value.split(".");
  return "$" + BigInt(whole).toLocaleString("en-US") + "." + fraction.replace(/0+$/, "").padEnd(2, "0") + " USDC";
}

export function formatTestUsdc(amount: string | number): string {
  return formatUsdc(amount).replace(/^\$/, "").replace(/ USDC$/, " test USDC");
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function shortHash(hash: string): string {
  if (hash.length < 14) return hash;
  return `${hash.slice(0, 8)}...${hash.slice(-4)}`;
}

export function acceptanceRate(accepted: number, declined: number, spam: number): number {
  const resolved = accepted + declined + spam;
  if (resolved === 0) return 0;
  return Math.round((accepted / resolved) * 1000) / 10;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}
