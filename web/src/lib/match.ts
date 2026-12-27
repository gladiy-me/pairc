import type { MatchScore, Profile } from "./types";

export interface MatchProvider {
  readonly name: string;
  score(self: Profile, other: Profile): Promise<MatchScore>;
}

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "your", "you", "are", "was",
  "a", "an", "to", "of", "in", "on", "or", "my", "me", "i", "who", "has",
]);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/gi, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 2 && !STOP.has(t));
}

function overlap(a: string[], b: string[]): string[] {
  const set = new Set(b);
  return [...new Set(a.filter((t) => set.has(t)))];
}

/// Deterministic matcher used when no model key is configured.
/// A pair is proposed only when each side's seek overlaps the other side's offer.
export class MockMatchProvider implements MatchProvider {
  readonly name = "mock";

  async score(self: Profile, other: Profile): Promise<MatchScore> {
    const seekHit = overlap(tokens(self.seek), tokens(other.offer));
    const offerHit = overlap(tokens(self.offer), tokens(other.seek));
    const raw = seekHit.length * 28 + offerHit.length * 12;
    const score = Math.max(0, Math.min(100, raw));
    const wouldAccept = seekHit.length >= 2 && score >= 28;
    const rationale = wouldAccept
      ? `Fit with ${other.displayName}: what they offer lines up with who you need.`
      : `Not enough overlap with ${other.displayName} to propose an intro.`;
    return { score, rationale, wouldAccept };
  }
}

type ChatResponse = {
  choices?: { message?: { content?: string } }[];
};

/// OpenAI-compatible scorer. Falls back to the mock if the key is missing or the call fails.
export class LlmMatchProvider implements MatchProvider {
  readonly name = "llm";
  private readonly fallback = new MockMatchProvider();

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1",
    private readonly model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
  ) {}

  async score(self: Profile, other: Profile): Promise<MatchScore> {
    if (!this.apiKey) return this.fallback.score(self, other);
    const prompt = [
      `You are ${self.displayName}'s agent on Pairc. Decide if your human would accept an intro.`,
      `Your human offers: ${self.offer}`,
      `Your human seeks: ${self.seek}`,
      `The other person is ${other.displayName} (${other.role}).`,
      `They offer: ${other.offer}`,
      `They seek: ${other.seek}`,
      `Reply with JSON only: {"score":0-100,"wouldAccept":boolean,"rationale":"one sentence in English"}.`,
      "Do not include emails, phone numbers, or other contact data.",
    ].join("\n");

    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return this.fallback.score(self, other);
      const data = (await res.json()) as ChatResponse;
      const content = data.choices?.[0]?.message?.content ?? "";
      const parsed = JSON.parse(content.replace(/^```json\s*|\s*```$/g, "")) as Partial<MatchScore>;
      const score = Math.max(0, Math.min(100, Number(parsed.score) || 0));
      return {
        score,
        wouldAccept: Boolean(parsed.wouldAccept) && score >= 50,
        rationale: String(parsed.rationale || "").slice(0, 400),
      };
    } catch {
      return this.fallback.score(self, other);
    }
  }
}

export function getMatchProvider(): MatchProvider {
  const key = process.env.OPENAI_API_KEY?.trim() ?? "";
  if (key) return new LlmMatchProvider(key);
  return new MockMatchProvider();
}

export async function negotiate(
  a: Profile,
  b: Profile,
  provider: MatchProvider = getMatchProvider(),
): Promise<{ scoreA: MatchScore; scoreB: MatchScore; propose: boolean }> {
  const [scoreA, scoreB] = await Promise.all([provider.score(a, b), provider.score(b, a)]);
  return { scoreA, scoreB, propose: scoreA.wouldAccept && scoreB.wouldAccept };
}

/// Pull a rough offer/seek pair out of a free-form onboarding message.
function cleanPhrase(text: string): string {
  const trimmed = text.trim().replace(/^[,.\s]+/, "").replace(/[.?!]+$/g, "").trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function draftFromConversation(text: string): { offer: string; seek: string; role: string } {
  const clean = text.trim().slice(0, 1200);
  const seekSplit = clean.split(/looking for|i need|seeking|want to find|who i need/i);
  if (seekSplit.length > 1) {
    const offer = cleanPhrase(seekSplit[0].replace(/^(i am|i'm|i ship|i build)\s+/i, "")) || cleanPhrase(clean);
    return {
      offer,
      seek: cleanPhrase(seekSplit.slice(1).join(" ")),
      role: "Arc builder",
    };
  }
  return {
    offer: cleanPhrase(clean),
    seek: "People who need what I build",
    role: "Arc builder",
  };
}
