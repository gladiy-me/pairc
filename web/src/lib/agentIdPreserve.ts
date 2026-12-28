/** Keep a stored ERC-8004 id when a later save omits or blanks `agentId`. */
export function preservedAgentId(incoming: string | undefined, existing: string | undefined): string {
  const next = incoming?.trim() ?? "";
  if (next) return next;
  return existing?.trim() ?? "";
}
