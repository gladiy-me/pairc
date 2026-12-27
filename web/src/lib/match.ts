import type { MatchScore, Profile } from "./types";

export interface MatchProvider {
  readonly name: string;
  score(self: Profile, other: Profile): Promise<MatchScore>;
}

const STOP = new Set([
  "the", "and", "for", "with", "that", "this", "from", "your", "you", "are", "was",
  "a", "an", "to", "of", "in", "on", "or", "my", "me", "i", "who", "has",
  "arc", "usdc", "apps", "app",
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
    const wouldAccept = seekHit.length >= 2;
    const score = wouldAccept
      ? fitScore(self, other, seekHit.length, offerHit.length)
      : Math.min(64, seekHit.length * 14 + offerHit.length * 6);
    const rationale = wouldAccept
      ? explainFit(self, other)
      : `${other.displayName} does not cover what you asked for: ${clip(self.seek, 88)}.`;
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

const DEMO_NOTES: Record<string, string> = {
  "demo:maya": "Maya is shipping a mobile USDC wallet on Arc and wants the launch live in January.",
  "demo:leo": "Leo launched two consumer fintech apps and has a January slot for a wallet launch.",
  "demo:aisha": "Aisha reviewed four Arc USDC contracts this quarter and has a January opening.",
  "demo:diego": "Diego makes markets on Arc and needs a risk dashboard before the next liquidity book.",
  "demo:priya": "Priya is a seed investor writing checks for technical Arc infrastructure founders raising this quarter.",
  "demo:noah": "Noah is building USDC indexing on Arc and is raising a seed round before launch.",
  "demo:elena": "Elena designs Arc wallet flows from the first screen through the shipped payment path.",
  "demo:sam": "Sam runs a community launch for Arc projects that are ready to go public this quarter.",
};

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim().replace(/[.]+$/, "");
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trim()}…`;
}

function midSentence(text: string, max: number): string {
  const clipped = clip(text, max);
  if (/^(A|An|The)\s/.test(clipped) || /^[A-Z][a-z]/.test(clipped)) {
    return clipped.charAt(0).toLowerCase() + clipped.slice(1);
  }
  return clipped;
}

function fitScore(self: Profile, other: Profile, seekHits: number, offerHits: number): number {
  const salt = [...`${self.id}:${other.id}`].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const varied = 82 + (salt % 13);
  return Math.min(94, varied + Math.min(2, Math.max(0, seekHits + offerHits - 4)));
}

export function explainFit(self: Profile, other: Profile): string {
  const note = DEMO_NOTES[other.id];
  const yours = midSentence(self.offer, 78);
  if (note) return `You're ${yours}. ${note}`;
  return `You're ${yours}. ${other.displayName} offers ${midSentence(other.offer, 72)}.`;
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
