import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeAbiParameters, encodeEventTopics, zeroAddress, zeroHash, type Log } from "viem";
import { preservedAgentId } from "./agentIdPreserve";
import { introEscrowHref, readIntroEscrowPrefill } from "./escrowPrefill";
import { HOST_REDIRECTS } from "./hostRedirect";
import { ARC_IDENTITY } from "./chain";
import { agentIdFromReceipt, agentRegistrationUri, portraitHref } from "./identity";
import { registration } from "./portrait";
import { KEYWORD_FALLBACK_PREFIX, LlmMatchProvider, MockMatchProvider, RateLimiter, labelKeywordFallback } from "./match";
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

test("blank onboarding saves keep a stored ERC-8004 agent id", () => {
  assert.equal(preservedAgentId(undefined, "42"), "42");
  assert.equal(preservedAgentId("", "42"), "42");
  assert.equal(preservedAgentId("  ", "42"), "42");
  assert.equal(preservedAgentId("7", "42"), "7");
  assert.equal(preservedAgentId(undefined, ""), "");
});

test("re-saving a profile without agentId does not wipe the stored id", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { upsertProfile, getProfileByOwner } = await import("./store");
  await upsertProfile("owner:agent-keep", {
    displayName: "Keep Agent",
    role: "Builder",
    offer: "Builds Arc apps",
    seek: "Auditors",
    contact: "keep.pairc",
    wallet: "0x1111111111111111111111111111111111111111",
    agentId: "42",
    locale: "en",
  });
  await upsertProfile("owner:agent-keep", {
    displayName: "Keep Agent",
    role: "Builder",
    offer: "Builds Arc apps again",
    seek: "Auditors",
    contact: "keep.pairc",
    wallet: "0x1111111111111111111111111111111111111111",
    locale: "en",
  });
  const omitted = await getProfileByOwner("owner:agent-keep");
  assert.equal(omitted?.agentId, "42");
  await upsertProfile("owner:agent-keep", {
    displayName: "Keep Agent",
    role: "Builder",
    offer: "Builds Arc apps again",
    seek: "Auditors",
    contact: "keep.pairc",
    wallet: "0x1111111111111111111111111111111111111111",
    agentId: "",
    locale: "en",
  });
  const blank = await getProfileByOwner("owner:agent-keep");
  assert.equal(blank?.agentId, "42");
  assert.equal(blank?.offer, "Builds Arc apps again");
});

test("intro escrow links prefill commitment, stake, wallet, and agent ids", () => {
  const href = introEscrowHref({
    commitment: "0xabc",
    amount: "5",
    recipient: "0x2222222222222222222222222222222222222222",
    mine: "11",
    theirs: "12",
  });
  const url = new URL(href, "https://pairc.xyz");
  assert.equal(url.pathname, "/escrow");
  assert.equal(url.searchParams.get("kind"), "intro");
  assert.equal(url.searchParams.get("commitment"), "0xabc");
  assert.equal(url.searchParams.get("amount"), "5");
  assert.equal(url.searchParams.get("recipient"), "0x2222222222222222222222222222222222222222");
  assert.equal(url.searchParams.get("mine"), "11");
  assert.equal(url.searchParams.get("theirs"), "12");
  assert.deepEqual(
    readIntroEscrowPrefill({
      commitment: "0xabc",
      amount: "5",
      recipient: "0x2222222222222222222222222222222222222222",
      mine: "11",
      theirs: "12",
    }),
    {
      commitment: "0xabc",
      amount: "5",
      recipient: "0x2222222222222222222222222222222222222222",
      mine: "11",
      theirs: "12",
    },
  );
});

test("pairc.vercel.app permanently redirects to pairc.xyz", () => {
  assert.equal(HOST_REDIRECTS.length, 1);
  assert.equal(HOST_REDIRECTS[0]?.source, "/:path*");
  assert.equal(HOST_REDIRECTS[0]?.destination, "https://pairc.xyz/:path*");
  assert.equal(HOST_REDIRECTS[0]?.permanent, true);
  assert.deepEqual(HOST_REDIRECTS[0]?.has, [{ type: "host", value: "pairc.vercel.app" }]);
});

test("registration receipt yields the ERC-8004 agent id and portrait link", () => {
  const log = {
    address: ARC_IDENTITY,
    topics: encodeEventTopics({
      abi: [registration],
      eventName: "Registered",
      args: { agentId: 19n, owner: zeroAddress },
    }),
    data: encodeAbiParameters([{ type: "string" }], ["https://pairc.xyz/agents"]),
    blockHash: zeroHash,
    blockNumber: 1n,
    transactionHash: zeroHash,
    transactionIndex: 0,
    logIndex: 0,
    removed: false,
  } as Log<bigint, number, false>;
  assert.equal(agentIdFromReceipt({ logs: [log], status: "success" }), "19");
  assert.equal(agentRegistrationUri("https://pairc.xyz/"), "https://pairc.xyz/agents");
  assert.equal(
    portraitHref("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", "19"),
    "/agents?tx=0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa&id=19",
  );
});

test("llm matcher asks for two sentences and forwards onchain reputation", async () => {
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
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  score: 91,
                  wouldAccept: true,
                  rationale: "Leo launched two consumer apps that need this wallet. Ask him about the January launch plan.",
                }),
              },
            },
          ],
        }),
        { status: 200 },
      );
    },
  );
  const scored = await provider.score(self, other, {
    selfReputation: { accepted: 3, declined: 1, spam: 0, expired: 0, uniqueCounterparties: 4 },
    otherReputation: { accepted: 8, declined: 0, spam: 0, expired: 1, uniqueCounterparties: 6 },
  });
  assert.equal(scored.provider, "llm");
  assert.match(bodies[0] || "", /exactly two specific English sentences/);
  assert.match(bodies[0] || "", /\\"accepted\\":8/);
  assert.match(bodies[0] || "", /candidateReputation/);
});

test("keyword fallback explanations are labeled when the model is unavailable", async () => {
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
  const mock = await new MockMatchProvider().score(self, other);
  const labeled = labelKeywordFallback(mock);
  assert.equal(labeled.fallback, true);
  assert.equal(labeled.provider, "mock");
  assert.equal(labeled.rationale.startsWith(KEYWORD_FALLBACK_PREFIX), true);
  const provider = new LlmMatchProvider("", "https://example.test/v1", "test-model", new RateLimiter(5, 60_000));
  const scored = await provider.score(self, other);
  assert.equal(scored.fallback, true);
  assert.match(scored.rationale, /^Keyword match: /);
});
