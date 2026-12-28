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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Hide a counterpart's name in rationale text without rewriting longer words. */
export function hideName(text: string, name: string): string {
  const first = name.split(" ")[0] ?? "";
  let next = text;
  if (name) next = next.replace(new RegExp(`\\b${escapeRegExp(name)}\\b`, "g"), "They");
  if (first.length > 2) next = next.replace(new RegExp(`\\b${escapeRegExp(first)}\\b`, "g"), "This person");
  return next;
}

export function trustLine(accepted: number | undefined): string {
  if (accepted === undefined) return "Trusted agent";
  return `Trusted agent · ${accepted} successful intro${accepted === 1 ? "" : "s"}`;
}
