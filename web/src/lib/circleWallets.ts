export type AgentWallet =
  { mode: "circle"; address: string; walletId: string } | { mode: "fallback"; address: string; reason: string };

type CircleClient = {
  createWalletSet: (input: { name: string }) => Promise<{ data?: { walletSet?: { id?: string } } }>;
  createWallets: (input: {
    idempotencyKey?: string;
    walletSetId: string;
    blockchains: string[];
    count: number;
    accountType?: "EOA" | "SCA";
    metadata?: { name: string; refId: string }[];
  }) => Promise<{ data?: { wallets?: { id?: string; address?: string }[] } }>;
};

const cache = globalThis as unknown as { paircWalletSetId?: string };

export function circleConfigured(): boolean {
  return Boolean(process.env.CIRCLE_API_KEY?.trim() && process.env.CIRCLE_ENTITY_SECRET?.trim());
}

async function client(): Promise<CircleClient> {
  const apiKey = process.env.CIRCLE_API_KEY?.trim() ?? "";
  const entitySecret = process.env.CIRCLE_ENTITY_SECRET?.trim() ?? "";
  const sdk = await import("@circle-fin/developer-controlled-wallets");
  return sdk.initiateDeveloperControlledWalletsClient({ apiKey, entitySecret }) as unknown as CircleClient;
}

async function walletSetId(circle: CircleClient): Promise<string> {
  const configured = process.env.CIRCLE_WALLET_SET_ID?.trim() ?? "";
  if (configured) return configured;
  if (cache.paircWalletSetId) return cache.paircWalletSetId;
  const created = await circle.createWalletSet({ name: "Pairc agent wallets" });
  const id = created.data?.walletSet?.id ?? "";
  if (!id) throw new Error("wallet set missing");
  cache.paircWalletSetId = id;
  return id;
}

/**
 * Create an Arc testnet developer-controlled wallet for an agent.
 * When Circle keys are absent, or the API call fails, the caller keeps the local wallet.
 */
export async function createAgentWallet(
  refId: string,
  name: string,
  fallbackAddress = "",
  idempotencyKey?: string,
): Promise<AgentWallet> {
  if (!circleConfigured()) {
    return { mode: "fallback", address: fallbackAddress, reason: "Circle keys are not set" };
  }
  try {
    const circle = await client();
    const setId = await walletSetId(circle);
    const created = await circle.createWallets({
      idempotencyKey,
      walletSetId: setId,
      blockchains: ["ARC-TESTNET"],
      count: 1,
      accountType: "EOA",
      metadata: [{ name: name.slice(0, 50) || "Pairc agent", refId: refId.slice(0, 50) }],
    });
    const wallet = created.data?.wallets?.[0];
    if (!wallet?.address || !wallet.id) {
      return { mode: "fallback", address: fallbackAddress, reason: "Circle returned no wallet" };
    }
    return { mode: "circle", address: wallet.address, walletId: wallet.id };
  } catch {
    return { mode: "fallback", address: fallbackAddress, reason: "Circle wallet request failed" };
  }
}
