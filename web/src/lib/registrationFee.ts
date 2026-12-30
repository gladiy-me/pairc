import { decodeFunctionResult, encodeFunctionData, formatUnits, type Address, type PublicClient } from "viem";
import { ARC_IDENTITY, arcTestnet, NATIVE_USDC_DECIMALS } from "./chain";
import { agentRegistrationUri, identityRegistryAbi } from "./identity";

export const registrationData = encodeFunctionData({
  abi: identityRegistryAbi,
  functionName: "register",
  args: [agentRegistrationUri()],
});

export function gasAmount(value: bigint) {
  return formatUnits(value, NATIVE_USDC_DECIMALS) + " test USDC";
}

export const messages = {
  funds: "Not enough test USDC for gas. Get USDC on Arc Testnet for this wallet, then check again.",
  rpc: "Could not reach Arc Testnet or read its fees. Check your connection and try again.",
  contract: "The Arc registry rejected the registration simulation. Check your agent or try again later.",
  network: "The RPC returned a different network. Check your Arc Testnet connection.",
  rejected: "You declined the wallet request. Registration stopped.",
  wallet: "Your wallet could not confirm registration. Check its network and transaction history before retrying.",
  estimate: "Gas estimation failed. Check your wallet’s Arc Testnet RPC and balance before retrying.",
};

type Failure = keyof typeof messages;
export function failureKind(error: unknown, fallback: Failure): Failure {
  let reason = "";
  let current = error;
  for (let i = 0; current && typeof current === "object" && i < 8; i++) {
    const e = current as Record<string, unknown>;
    if (e.code === 4001 || e.name === "UserRejectedRequestError") return "rejected";
    reason += " " + [e.name, e.shortMessage, e.details, e.message].filter((s) => typeof s === "string").join(" ");
    current = e.cause;
  }
  if (/insufficient funds|insufficient balance|gas required exceeds allowance|InsufficientFundsError/i.test(reason))
    return "funds";
  if (/chainmismatch|chain mismatch|wrong network/i.test(reason)) return "network";
  if (/execution reverted|ExecutionRevertedError|ContractFunctionReverted/i.test(reason)) return "contract";
  if (/timeout|timed out|failed to fetch|httpRequestError|rate limit|network error/i.test(reason)) return "rpc";
  if (/gas estimation failed|cannot estimate gas|estimateGasExecutionError/i.test(reason)) return "estimate";
  return fallback;
}

type Quote = {
  balance: bigint;
  fee: bigint;
  maximum: bigint;
  limits: { gas: bigint; maxFeePerGas: bigint; maxPriorityFeePerGas: bigint };
};
export type FeeReview = { quote?: Quote; issue?: Failure; address: Address; increased?: boolean };

async function loadQuote(client: PublicClient, address: Address): Promise<FeeReview> {
  const request = { account: address, to: ARC_IDENTITY, data: registrationData };
  try {
    if ((await client.getChainId()) !== arcTestnet.id) return { address, issue: "network" };
    // Omit fee fields during simulation. Otherwise a low balance can appear as a contract revert.
    const [balance, price, rates, units, simulation] = await Promise.all([
      client.getBalance({ address }),
      client.getGasPrice(),
      client.estimateFeesPerGas(),
      client.estimateGas(request),
      client.call(request),
    ]);
    if (!simulation.data || simulation.data.length !== 66) return { address, issue: "contract" };
    decodeFunctionResult({ abi: identityRegistryAbi, functionName: "register", data: simulation.data });
    const { maxFeePerGas, maxPriorityFeePerGas } = rates;
    if (units <= 0n || price <= 0n || maxFeePerGas <= 0n || maxFeePerGas < maxPriorityFeePerGas)
      return { address, issue: "rpc" };
    // Reserve 20% gas headroom. The wallet checks affordability against the full fee cap.
    const gas = (units * 120n + 99n) / 100n;
    const maximum = gas * maxFeePerGas;
    const fee = units * (price > maxFeePerGas ? maxFeePerGas : price);
    const quote = { balance, fee, maximum, limits: { gas, maxFeePerGas, maxPriorityFeePerGas } };
    return { address, quote, issue: balance < maximum ? "funds" : undefined };
  } catch (error) {
    return { address, issue: failureKind(error, "rpc") };
  }
}

export async function checkRegistration(client: PublicClient, address: Address): Promise<FeeReview> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<FeeReview>((resolve) => {
    timer = setTimeout(() => resolve({ address, issue: "rpc" }), 12000);
  });
  try {
    return await Promise.race([loadQuote(client, address), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export function canContinue(previous: FeeReview | undefined, next: FeeReview) {
  return (
    !!previous?.quote &&
    !previous.issue &&
    !!next.quote &&
    !next.issue &&
    previous.address === next.address &&
    next.quote.maximum <= previous.quote.maximum
  );
}
