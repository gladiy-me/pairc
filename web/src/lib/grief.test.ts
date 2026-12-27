import assert from "node:assert/strict";
import { test } from "node:test";
import { canDisputeSpam, recordedSpamStatus } from "./grief";

test("an agent-accepted spam mark is recorded as a decline", () => {
  assert.equal(recordedSpamStatus(true), "declined");
  assert.equal(recordedSpamStatus(false), "spam");
});

test("the sender can dispute a spam mark once", () => {
  assert.equal(canDisputeSpam({ myStatus: "accepted", theirStatus: "spam", disputeStatus: "" }), true);
  assert.equal(canDisputeSpam({ myStatus: "accepted", theirStatus: "spam", disputeStatus: "open" }), false);
  assert.equal(canDisputeSpam({ myStatus: "spam", theirStatus: "pending", disputeStatus: "" }), false);
  assert.equal(canDisputeSpam({ myStatus: "pending", theirStatus: "declined", disputeStatus: "" }), false);
});

test("partial slash of 6-decimal USDC truncates toward the refund", () => {
  const stake = 100_001;
  const slash = Math.floor((stake * 5_000) / 10_000);
  const refund = stake - slash;
  assert.equal(slash, 50_000);
  assert.equal(refund, 50_001);
  assert.equal(slash + refund, stake);
});
