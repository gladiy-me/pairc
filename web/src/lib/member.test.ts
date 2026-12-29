import test from "node:test";
import assert from "node:assert/strict";
import type { MemberDeposit } from "./chainIndex";
import {
  amount,
  agentStatus,
  inboxEvent,
  depositHref,
  depositStatus,
  heldTotal,
  matchStatus,
  openReward,
  preferences,
  type Match,
  type Reward,
} from "./member";

test("inbox changes distinguish a new introduction, a one-sided reply and a confirmed pair", () => {
  const pending = { id: "a", myStatus: "pending", theirStatus: "pending", other: { demo: false } } as Match;
  const waiting: Match = { ...pending, myStatus: "accepted" };
  const mutual: Match = { ...waiting, theirStatus: "accepted" };
  const another: Match = { ...pending, id: "b" };
  assert.equal(inboxEvent(undefined, [pending, mutual]), null);
  assert.equal(inboxEvent([waiting], [pending, { ...pending, id: "demo", demo: true }]), null);
  assert.equal(inboxEvent([], [{ ...mutual, other: { ...mutual.other, demo: true } }]), null);
  assert.deepEqual(inboxEvent([], [pending]), { kind: "arrival", id: "a" });
  assert.equal(inboxEvent([pending], [waiting]), null);
  assert.equal(inboxEvent([pending], [{ ...pending, myStatus: "declined" }]), null);
  assert.equal(inboxEvent([waiting], [{ ...waiting, theirStatus: "spam" }]), null);
  assert.deepEqual(inboxEvent([pending], [mutual]), { kind: "mutual", id: "a" });
  assert.deepEqual(inboxEvent([waiting], [another, mutual]), { kind: "mutual", id: "a" });
  assert.equal(inboxEvent([mutual, another], [another, mutual]), null);
});

test("the agent reports only known inbox or brief activity", () => {
  assert.equal(agentStatus(undefined, false, false, false), "Waiting for your brief");
  assert.equal(agentStatus(undefined, true, true, false), "Inbox unavailable");
  assert.equal(agentStatus(0, false, true, true), "Updating your brief…");
  assert.equal(agentStatus(0, false, true, false), "No introductions to review");
  assert.equal(agentStatus(1, false, true, false), "1 introduction ready for review");
  assert.equal(agentStatus(2, false, true, false), "2 introductions ready for review");
});

test("only two positive decisions produce a mutual introduction", () => {
  const decisions = ["accepted", "declined", "pending", "spam"] as const;
  for (const myStatus of decisions)
    for (const theirStatus of decisions) {
      assert.equal(
        matchStatus({ myStatus, theirStatus }) === "Mutual yes",
        myStatus === "accepted" && theirStatus === "accepted",
      );
    }
  assert.equal(matchStatus({ myStatus: "pending", theirStatus: "declined" }), "Passed");
});
test("outgoing balances count only escrowed amounts, including held slashes", () => {
  const row: MemberDeposit = {
    introId: "1",
    stake: "10000001",
    slashHeld: "0",
    status: "pending",
    label: "",
    commitment: "",
    txHash: "",
    direction: "sent",
  };
  const held = { ...row, status: "spam_disputed", slashHeld: "2000000" };
  assert.equal(
    amount(
      heldTotal([
        row,
        { ...row, direction: "received" },
        held,
        { ...row, status: "accepted" },
        { ...row, status: "expired" },
      ]),
    ),
    "12.000001",
  );
  assert.equal(amount("100000000000000000001"), "100,000,000,000,000.000001");
  assert.equal(amount(0n), "0.00");
  assert.equal(depositStatus(held), "Disputed");
  assert.equal(depositStatus({ ...held, status: "spam_overturned" }), "Refunded");
  assert.equal(depositStatus({ ...row, status: "accepted" }), "Released");
});
test("escrow link preserves a zero agent ID and the saved deposit", () => {
  const item = { commitment: "intro", other: { wallet: "recipient", agentId: "6" } } as Match;
  assert.equal(
    depositHref(item, "0", "25"),
    "/escrow?kind=intro&commitment=intro&amount=25&recipient=recipient&mine=0&theirs=6",
  );
  assert.deepEqual(preferences("invalid"), { stake: "5", cap: "5" });
  assert.deepEqual(preferences('{"stake":"25","cap":"20"}'), { stake: "25", cap: "5" });
});
test("open rewards exclude examples and respect onchain settlement", () => {
  const row = { status: "open", demo: false, onchain: null } as Reward;
  assert.ok(openReward(row));
  assert.ok(!openReward({ ...row, demo: true }));
  assert.ok(!openReward({ ...row, onchain: { status: "paid" } } as Reward));
});
test("member deposits include both directions and repeated deposits, excluding other wallets", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { sql } = await import("./db");
  const { depositsForWallet } = await import("./chainIndex");
  const wallets = ["a", "b", "c"].map((c) => "0x" + c.repeat(40));
  await sql(
    `insert into onchain_intros(intro_id, requester,recipient,stake, status,last_block) values
 ('91',$1,$2,'1000000','pending',100), ('92',$2,$1,'2000000','accepted',101),
 ('93',$1,$2,'3000000','pending',102), ('94',$2,$3,'9000000','pending',103)`,
    wallets,
  );
  const rows = await depositsForWallet(wallets[0].toUpperCase());
  assert.deepEqual(
    rows.map((d) => [d.introId, d.direction]),
    [
      ["93", "sent"],
      ["92", "received"],
      ["91", "sent"],
    ],
  );
  assert.equal(amount(heldTotal(rows)), "4.00");
  assert.deepEqual(await depositsForWallet(), []);
});
