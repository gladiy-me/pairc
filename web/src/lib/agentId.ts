const MAX_UINT256 = "115792089237316195423570985008687907853269984665640564039457584007913129639935";

/** ERC-8004 agent ids are ERC-721 token ids. Decimal uint256, including zero. */
export function isErc8004AgentId(value: string): boolean {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) return false;
  if (value.length < MAX_UINT256.length) return true;
  if (value.length > MAX_UINT256.length) return false;
  return value <= MAX_UINT256;
}

export function formatAgentId(value: string): string {
  if (!isErc8004AgentId(value)) return "Unregistered";
  return `ERC-8004 #${value}`;
}
