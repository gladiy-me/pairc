import { parseAbi } from "viem";
import { ARC_IDENTITY } from "./chain";
import { registeredIds } from "./portrait";

export { ARC_IDENTITY };

export const identityRegistryAbi = parseAbi([
  "function ownerOf(uint256 agentId) view returns (address)",
  "function register(string agentURI) returns (uint256 agentId)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
]);

/** Public agentURI written at registration. Pairc does not host a separate metadata file. */
export function agentRegistrationUri(origin = "https://pairc.xyz"): string {
  return `${origin.replace(/\/$/, "")}/agents`;
}

export function portraitHref(tx: string, agentId: string): string {
  const params = new URLSearchParams({ tx, id: agentId });
  return `/agents?${params.toString()}`;
}

export function agentIdFromReceipt(receipt: Parameters<typeof registeredIds>[0]): string {
  return registeredIds(receipt)[0] ?? "";
}
