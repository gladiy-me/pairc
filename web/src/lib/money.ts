import { parseUnits } from "viem";
export function units(value: string, kind: "intro" | "bounty") {
  if (!/^\d{1,6}(\.\d{1,6})?$/.test(value)) throw Error("Use up to six decimal places.");
  const amount = parseUnits(value, 6);
  if (kind === "intro" && (amount < 100000n || amount > 1000000000n)) throw Error("Enter 0.1 to 1,000 USDC.");
  if (kind === "bounty" && (amount < 1000000n || amount > 100000000000n)) throw Error("Enter 1 to 100,000 USDC.");
  return amount;
}
