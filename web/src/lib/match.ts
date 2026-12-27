import type { MatchScore, Profile } from "./types";

export interface MatchProvider {
  readonly name: string;
  score(self: Profile, other: Profile, locale: "ru" | "en"): Promise<MatchScore>;
}

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "your", "you", "are", "was",
  "a", "an", "to", "of", "in", "on", "or", "my", "me", "i",
  "и", "в", "на", "для", "что", "как", "это", "или", "по", "из", "не", "я", "мне", "мой", "моя",
]);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9а-яё\s-]/gi, " ")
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

  async score(self: Profile, other: Profile, locale: "ru" | "en"): Promise<MatchScore> {
    const seekHit = overlap(tokens(self.seek), tokens(other.offer));
    const offerHit = overlap(tokens(self.offer), tokens(other.seek));
    const raw = seekHit.length * 28 + offerHit.length * 12;
    const score = Math.max(0, Math.min(100, raw));
    const wouldAccept = seekHit.length >= 2 && score >= 28;
    const rationale =
      locale === "ru"
        ? wouldAccept
          ? `Агент видит пересечение: вы ищете «${seekHit.slice(0, 4).join(", ")}», а ${other.displayName} это предлагает.`
          : `Слабое пересечение с профилем ${other.displayName}: агент не стал бы предлагать знакомство.`
        : wouldAccept
          ? `Your agent sees overlap: you seek “${seekHit.slice(0, 4).join(", ")}”, and ${other.displayName} offers that.`
          : `Weak overlap with ${other.displayName}: the agent would not propose an intro.`;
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

  async score(self: Profile, other: Profile, locale: "ru" | "en"): Promise<MatchScore> {
    if (!this.apiKey) return this.fallback.score(self, other, locale);
    const lang = locale === "ru" ? "Russian" : "English";
    const prompt = [
      `You are ${self.displayName}'s agent on Pairc. Decide if your human would accept an intro.`,
      `Your human offers: ${self.offer}`,
      `Your human seeks: ${self.seek}`,
      `The other person is ${other.displayName} (${other.role}).`,
      `They offer: ${other.offer}`,
      `They seek: ${other.seek}`,
      `Reply with JSON only: {"score":0-100,"wouldAccept":boolean,"rationale":"one sentence in ${lang}"}.`,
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
      if (!res.ok) return this.fallback.score(self, other, locale);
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
      return this.fallback.score(self, other, locale);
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
  locale: "ru" | "en",
  provider: MatchProvider = getMatchProvider(),
): Promise<{ scoreA: MatchScore; scoreB: MatchScore; propose: boolean }> {
  const [scoreA, scoreB] = await Promise.all([
    provider.score(a, b, locale),
    provider.score(b, a, locale),
  ]);
  return { scoreA, scoreB, propose: scoreA.wouldAccept && scoreB.wouldAccept };
}

/// Pull a rough offer/seek pair out of a free-form onboarding message.
export function draftFromConversation(text: string, locale: "ru" | "en"): { offer: string; seek: string; role: string } {
  const clean = text.trim().slice(0, 1200);
  const seekSplit = locale === "ru"
    ? clean.split(/ищу|нужен|нужна|нужно|хочу найти/i)
    : clean.split(/looking for|i need|seeking|want to find/i);
  if (seekSplit.length > 1) {
    return {
      offer: seekSplit[0].replace(/^(я|i am|i'm)\s+/i, "").trim() || clean,
      seek: seekSplit.slice(1).join(" ").trim(),
      role: locale === "ru" ? "участник Arc" : "Arc builder",
    };
  }
  return {
    offer: clean,
    seek: locale === "ru" ? "люди, которым полезно то, что я делаю" : "people who need what I build",
    role: locale === "ru" ? "участник Arc" : "Arc builder",
  };
}
