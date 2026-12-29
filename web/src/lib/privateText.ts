// Public copy and provider inputs. Heuristics cannot guarantee anonymity in free text.
export function privateText(text: string, name = "") {
  const cleaned = text.replace(
    /https?:\/\/\S+|www\.\S+|(?:[\w.+-]+)?@[\w.-]+|0x[a-f\d]{40,}|(?:\+?\d[\s().-]*){8,}/gi,
    "[private]",
  );
  const parts = name
    .trim()
    .split(/\s+/)
    .filter((p) => p.length > 1);
  return parts.reduce(
    (s, p) =>
      s.replace(
        new RegExp("(?<![\\p{L}\\p{N}])" + p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}\\p{N}])", "giu"),
        "[member]",
      ),
    cleaned,
  );
}
