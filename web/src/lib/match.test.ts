import assert from "node:assert/strict";
import { test } from "node:test";
import { ConcurrencyGate, LlmMatchProvider, MockMatchProvider, RateLimiter, draftFromConversation, llmConcurrency, llmRateLimit, negotiate, parseMatchScore } from "./match";
import { isErc8004AgentId } from "./agentId";
import { USDC_DECIMALS, NATIVE_USDC_DECIMALS } from "./chain";
import { circleConfigured, createAgentWallet } from "./circleWallets";
import { hideName } from "./introCopy";
import { escrowsDeployed, readDeployments } from "./deployments";
import type { Profile } from "./types";

function profile(partial: Partial<Profile> & Pick<Profile, "id" | "displayName" | "offer" | "seek">): Profile {
  return {
    ownerKey: partial.id,
    role: "builder",
    contact: "",
    wallet: "",
    agentId: "",
    locale: "en",
    demo: true,
    ...partial,
  };
}

test("mock matcher proposes only when both sides would accept", async () => {
  const founder = profile({
    id: "a",
    displayName: "Maya",
    offer: "mobile wallet app on Arc",
    seek: "mobile growth marketer for app launch",
  });
  const marketer = profile({
    id: "b",
    displayName: "Leo",
    offer: "mobile growth marketer and app launch",
    seek: "developer building a mobile wallet app",
  });
  const trader = profile({
    id: "c",
    displayName: "Diego",
    offer: "perp liquidity",
    seek: "risk dashboard",
  });

  const yes = await negotiate(founder, marketer, new MockMatchProvider());
  assert.equal(yes.propose, true);
  assert.ok(yes.scoreA.score >= 82 && yes.scoreA.score <= 94);
  assert.ok(yes.scoreB.score >= 82 && yes.scoreB.score <= 94);
  assert.match(yes.scoreA.rationale, /You're mobile wallet app on Arc/i);
  assert.match(yes.scoreA.rationale, /Leo offers mobile growth marketer/i);
  assert.doesNotMatch(yes.scoreA.rationale, /lines up with who you need/i);
  assert.doesNotMatch(yes.scoreA.rationale, /asked for A /);

  const no = await negotiate(founder, trader, new MockMatchProvider());
  assert.equal(no.propose, false);
});

test("demo auditor rationale names the concrete opening", async () => {
  const builder = profile({
    id: "viewer",
    displayName: "Dev Viewer",
    offer: "Shipping a USDC payments app on Arc before launch.",
    seek: "A smart contract auditor for Arc apps that move USDC.",
  });
  const aisha = profile({
    id: "demo:aisha",
    displayName: "Aisha Rahman",
    offer: "Smart contract auditor who reviewed four Arc USDC contracts this quarter and has a January opening.",
    seek: "Arc teams shipping USDC apps that need an audit before a January launch.",
  });
  const scored = await new MockMatchProvider().score(builder, aisha);
  assert.equal(scored.wouldAccept, true);
  assert.match(scored.rationale, /You're shipping a USDC payments app/i);
  assert.match(scored.rationale, /Aisha reviewed four Arc USDC contracts/i);
  assert.match(scored.rationale, /January opening/);
  assert.doesNotMatch(scored.rationale, /asked for A /);
  assert.ok(scored.score >= 82 && scored.score <= 94);
});

test("conversation draft splits offer and seek", () => {
  const draft = draftFromConversation("I build Arc indexers. Looking for a smart contract auditor.");
  assert.equal(draft.offer, "Arc indexers");
  assert.equal(draft.seek, "A smart contract auditor");
});

test("conversation draft keeps a clean sentence", () => {
  const draft = draftFromConversation(
    "I ship a mobile USDC wallet on Arc. Looking for a growth marketer who has launched mobile apps.",
  );
  assert.equal(draft.offer, "A mobile USDC wallet on Arc");
  assert.equal(draft.seek, "A growth marketer who has launched mobile apps");
});

test("ERC-20 USDC uses 6 decimals and native gas uses 18", () => {
  assert.equal(USDC_DECIMALS, 6);
  assert.equal(NATIVE_USDC_DECIMALS, 18);
});

test("ERC-8004 agent ids are decimal token ids", () => {
  assert.equal(isErc8004AgentId("0"), true);
  assert.equal(isErc8004AgentId("42"), true);
  assert.equal(isErc8004AgentId("demo-1"), false);
  assert.equal(isErc8004AgentId("01"), false);
  assert.equal(isErc8004AgentId(""), false);
});

test("match schema rejects unstructured model output", () => {
  assert.equal(parseMatchScore({ score: 88, wouldAccept: true, rationale: "Leo has a January slot for this wallet launch." })?.score, 88);
  assert.equal(parseMatchScore({ score: 88.5, wouldAccept: true, rationale: "Leo has a January slot for this wallet launch." }), null);
  assert.equal(parseMatchScore({ score: 88, wouldAccept: "yes", rationale: "Leo has a January slot for this wallet launch." }), null);
  assert.equal(parseMatchScore({ score: 140, wouldAccept: true, rationale: "Leo has a January slot for this wallet launch." }), null);
  assert.equal(parseMatchScore("not json"), null);
});

test("rate limiter blocks after the window fills", () => {
  const limiter = new RateLimiter(2, 60_000);
  assert.equal(limiter.allow(1_000), true);
  assert.equal(limiter.allow(1_100), true);
  assert.equal(limiter.allow(1_200), false);
  assert.equal(limiter.allow(62_000), true);
});

test("llm matcher falls back when the model output fails the schema", async () => {
  const self = profile({
    id: "a",
    displayName: "Maya",
    offer: "mobile wallet app on Arc",
    seek: "mobile growth marketer for app launch",
  });
  const other = profile({
    id: "b",
    displayName: "Leo",
    offer: "mobile growth marketer and app launch",
    seek: "developer building a mobile wallet app",
  });
  const provider = new LlmMatchProvider(
    "test-key",
    "https://example.test/v1",
    "test-model",
    new RateLimiter(5, 60_000),
    async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "{\"score\":\"high\"}" } }] }), { status: 200 }),
  );
  const scored = await provider.score(self, other);
  const mock = await new MockMatchProvider().score(self, other);
  assert.equal(scored.rationale, `Keyword match: ${mock.rationale}`);
  assert.equal(scored.wouldAccept, mock.wouldAccept);
  assert.equal(scored.fallback, true);
  assert.equal(scored.provider, "mock");
});

test("llm matcher defaults to a high rate limit and bounded concurrency", () => {
  const previousRate = process.env.OPENAI_MATCH_RATE_LIMIT;
  const previousConcurrency = process.env.OPENAI_MATCH_CONCURRENCY;
  delete process.env.OPENAI_MATCH_RATE_LIMIT;
  delete process.env.OPENAI_MATCH_CONCURRENCY;
  assert.equal(llmRateLimit(), 300);
  assert.equal(llmConcurrency(), 5);
  process.env.OPENAI_MATCH_RATE_LIMIT = "40";
  process.env.OPENAI_MATCH_CONCURRENCY = "9";
  assert.equal(llmRateLimit(), 40);
  assert.equal(llmConcurrency(), 6);
  if (previousRate) process.env.OPENAI_MATCH_RATE_LIMIT = previousRate;
  else delete process.env.OPENAI_MATCH_RATE_LIMIT;
  if (previousConcurrency) process.env.OPENAI_MATCH_CONCURRENCY = previousConcurrency;
  else delete process.env.OPENAI_MATCH_CONCURRENCY;
});

test("llm matcher retries once without reasoning_effort after a 400", async () => {
  const self = profile({
    id: "a",
    displayName: "Maya",
    offer: "mobile wallet app on Arc",
    seek: "mobile growth marketer for app launch",
  });
  const other = profile({
    id: "b",
    displayName: "Leo",
    offer: "mobile growth marketer and app launch",
    seek: "developer building a mobile wallet app",
  });
  const bodies: string[] = [];
  const provider = new LlmMatchProvider(
    "test-key",
    "https://example.test/v1",
    "test-model",
    new RateLimiter(5, 60_000),
    async (_url, init) => {
      bodies.push(String(init?.body || ""));
      if (bodies.length === 1) return new Response("nope", { status: 400 });
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ score: 90, wouldAccept: true, rationale: "Leo has a January slot for this wallet launch." }) } }],
        }),
        { status: 200 },
      );
    },
  );
  const scored = await provider.score(self, other);
  assert.equal(scored.provider, "llm");
  assert.equal(bodies.length, 2);
  assert.match(bodies[0] || "", /"reasoning_effort":"low"/);
  assert.doesNotMatch(bodies[1] || "", /reasoning_effort/);
});

test("llm fallback logs a timeout and not the key or prompt", async () => {
  const self = profile({
    id: "a",
    displayName: "Maya",
    offer: "mobile wallet app on Arc",
    seek: "mobile growth marketer for app launch",
  });
  const other = profile({
    id: "b",
    displayName: "Leo",
    offer: "mobile growth marketer and app launch",
    seek: "developer building a mobile wallet app",
  });
  const lines: string[] = [];
  const original = console.warn;
  console.warn = (line?: unknown) => {
    lines.push(String(line));
  };
  try {
    const provider = new LlmMatchProvider(
      "secret-key-value",
      "https://example.test/v1",
      "test-model",
      new RateLimiter(5, 60_000),
      async () => {
        const error = new Error("aborted");
        error.name = "TimeoutError";
        throw error;
      },
    );
    const scored = await provider.score(self, other);
    assert.equal(scored.provider, "mock");
    assert.equal(scored.fallback, true);
    assert.match(scored.rationale, /^Keyword match: /);
  } finally {
    console.warn = original;
  }
  assert.equal(lines.length, 1);
  assert.match(lines[0] || "", /"reason":"timeout"/);
  assert.doesNotMatch(lines[0] || "", /secret-key-value/);
  assert.doesNotMatch(lines[0] || "", /mobile wallet/);
});

test("llm fallback logs the reason and not the key or prompt", async () => {
  const self = profile({
    id: "a",
    displayName: "Maya",
    offer: "mobile wallet app on Arc",
    seek: "mobile growth marketer for app launch",
  });
  const other = profile({
    id: "b",
    displayName: "Leo",
    offer: "mobile growth marketer and app launch",
    seek: "developer building a mobile wallet app",
  });
  const lines: string[] = [];
  const original = console.warn;
  console.warn = (line?: unknown) => {
    lines.push(String(line));
  };
  try {
    const provider = new LlmMatchProvider(
      "secret-key-value",
      "https://example.test/v1",
      "test-model",
      new RateLimiter(5, 60_000),
      async () => new Response("upstream", { status: 503 }),
    );
    const scored = await provider.score(self, other);
    assert.equal(scored.provider, "mock");
    assert.equal(scored.fallback, true);
    assert.match(scored.rationale, /^Keyword match: /);
  } finally {
    console.warn = original;
  }
  assert.equal(lines.length, 1);
  assert.match(lines[0] || "", /"reason":"http_status"/);
  assert.match(lines[0] || "", /"status":503/);
  assert.doesNotMatch(lines[0] || "", /secret-key-value/);
  assert.doesNotMatch(lines[0] || "", /mobile wallet/);
});

test("llm concurrency gate caps parallel model calls", async () => {
  const gate = new ConcurrencyGate(2);
  let active = 0;
  let peak = 0;
  await Promise.all(
    Array.from({ length: 6 }, () =>
      gate.run(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise((resolve) => setTimeout(resolve, 20));
        active -= 1;
      }),
    ),
  );
  assert.equal(peak, 2);
});

test("llm matcher accepts a schema-valid structured reply", async () => {
  const self = profile({
    id: "a",
    displayName: "Maya",
    offer: "mobile wallet app on Arc",
    seek: "mobile growth marketer for app launch",
  });
  const other = profile({
    id: "b",
    displayName: "Leo",
    offer: "mobile growth marketer and app launch",
    seek: "developer building a mobile wallet app",
  });
  const provider = new LlmMatchProvider(
    "test-key",
    "https://example.test/v1",
    "test-model",
    new RateLimiter(5, 60_000),
    async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  score: 91,
                  wouldAccept: true,
                  rationale: "Leo launched two consumer apps and has a January slot for this wallet.",
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
  );
  const scored = await provider.score(self, other);
  assert.equal(scored.score, 91);
  assert.equal(scored.wouldAccept, true);
  assert.match(scored.rationale, /January slot/);
});

test("hidden counterpart names do not rewrite longer words", () => {
  assert.equal(
    hideName("Sample sent intro. Sam can review the launch.", "Sam Okonkwo"),
    "Sample sent intro. This person can review the launch.",
  );
  assert.equal(hideName("Sam Okonkwo offered a January slot.", "Sam Okonkwo"), "They offered a January slot.");
});

test("circle wallets fall back when keys are absent", async () => {
  const previousKey = process.env.CIRCLE_API_KEY;
  const previousSecret = process.env.CIRCLE_ENTITY_SECRET;
  delete process.env.CIRCLE_API_KEY;
  delete process.env.CIRCLE_ENTITY_SECRET;
  assert.equal(circleConfigured(), false);
  const wallet = await createAgentWallet("user:test", "Maya", "0xabc");
  assert.equal(wallet.mode, "fallback");
  assert.equal(wallet.address, "0xabc");
  if (previousKey) process.env.CIRCLE_API_KEY = previousKey;
  if (previousSecret) process.env.CIRCLE_ENTITY_SECRET = previousSecret;
});

test("arc deployment file publishes the live escrow addresses", () => {
  const deployments = readDeployments();
  assert.equal(deployments.introEscrow, "0xA5d5e52904f147e8D5b832Fcf31DF77a25F7Afba");
  assert.equal(deployments.bountyEscrow, "0x83d7e03f907f97aD0e2Eba8f1120a1933F79B00D");
  assert.equal(escrowsDeployed(deployments), true);
});

test("arc deployment file records deploy blocks for backfill", async () => {
  const file = await import("./deployments.arc.json");
  assert.equal(file.default.deployBlocks.introEscrow, 79665482);
  assert.equal(file.default.deployBlocks.bountyEscrow, 79665484);
  assert.equal(file.default.deployBlocks.paircReputation, 79665477);
});

test("escrow deployment state stays off until both addresses exist", () => {
  assert.equal(escrowsDeployed({ introEscrow: "", bountyEscrow: "", paircReputation: "", config: "" }), false);
  assert.equal(
    escrowsDeployed({
      introEscrow: "0x1111111111111111111111111111111111111111",
      bountyEscrow: "0x2222222222222222222222222222222222222222",
      paircReputation: "",
      config: "",
    }),
    true,
  );
});
