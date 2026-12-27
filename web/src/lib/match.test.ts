import assert from "node:assert/strict";
import { test } from "node:test";
import { MockMatchProvider, draftFromConversation, negotiate } from "./match";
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
