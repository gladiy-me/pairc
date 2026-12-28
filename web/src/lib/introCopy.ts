export function whyYouFit(rationale: string, offer: string): [string, string] {
  const sentences = rationale
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (sentences.length >= 2) return [sentences[0], sentences.slice(1).join(" ")];
  const first = sentences[0] || "Your agents both saw a fit worth a conversation.";
  const second = offer
    ? `They can help with this: ${offer}`
    : "Contacts stay hidden until you both say yes.";
  return [first, second];
}

export function trustLine(accepted: number | undefined): string {
  if (accepted === undefined) return "Trusted agent";
  return `Trusted agent · ${accepted} successful intro${accepted === 1 ? "" : "s"}`;
}
