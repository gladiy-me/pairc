export type IntroEscrowPrefill = {
  commitment?: string;
  amount?: string;
  recipient?: string;
  mine?: string;
  theirs?: string;
};

function clean(value: string | undefined): string {
  return value?.trim() ?? "";
}

/** Build `/escrow?kind=intro&...` with every known intro field prefilled. */
export function introEscrowHref(input: IntroEscrowPrefill): string {
  const params = new URLSearchParams({ kind: "intro" });
  const commitment = clean(input.commitment);
  const amount = clean(input.amount);
  const recipient = clean(input.recipient);
  const mine = clean(input.mine);
  const theirs = clean(input.theirs);
  if (commitment) params.set("commitment", commitment);
  if (amount) params.set("amount", amount);
  if (recipient) params.set("recipient", recipient);
  if (mine) params.set("mine", mine);
  if (theirs) params.set("theirs", theirs);
  return `/escrow?${params.toString()}`;
}

export function readIntroEscrowPrefill(params: Record<string, string | undefined>): IntroEscrowPrefill {
  return {
    commitment: clean(params.commitment),
    amount: clean(params.amount),
    recipient: clean(params.recipient),
    mine: clean(params.mine),
    theirs: clean(params.theirs),
  };
}
