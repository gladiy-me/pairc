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

  const no = await negotiate(founder, trader, new MockMatchProvider());
  assert.equal(no.propose, false);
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
