import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, getAddress, zeroHash } from "viem";
import { decodeContractLogs, introEscrowEvents, bountyEscrowEvents, reputationEvents } from "./chainEvents";
import { deployBlocks, LOG_RANGE } from "./chainSync";
import addresses from "./deployments.arc.json";

const contracts = {
  introEscrow: addresses.introEscrow,
  bountyEscrow: addresses.bountyEscrow,
  paircReputation: addresses.paircReputation,
};

function topicHash(value: string): `0x${string}` {
  return value as `0x${string}`;
}

test("deployment file records deploy blocks for the live contracts", () => {
  const blocks = deployBlocks();
  assert.equal(blocks.introEscrow, 79665482);
  assert.equal(blocks.bountyEscrow, 79665484);
  assert.equal(blocks.paircReputation, 79665477);
  assert.ok(LOG_RANGE <= 10000);
});

test("decode IntroOpened, BountyPosted, and OutcomeRecorded logs", () => {
  const requester = getAddress(addresses.introEscrow);
  const recipient = getAddress(addresses.bountyEscrow);
  const commitment = "0x1111111111111111111111111111111111111111111111111111111111111111" as const;
  const logs = [
    {
      address: addresses.introEscrow,
      topics: encodeEventTopics({
        abi: introEscrowEvents,
        eventName: "IntroOpened",
        args: { introId: 7n, requester, recipient },
      }),
      data: encodeAbiParameters(
        [
          { type: "uint256" },
          { type: "uint256" },
          { type: "bytes32" },
          { type: "uint256" },
          { type: "uint64" },
        ],
        [1n, 2n, commitment, 100000n, 86400n],
      ),
      transactionHash: topicHash("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"),
      logIndex: 2,
      blockNumber: 10n,
      blockHash: topicHash("0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"),
    },
    {
      address: addresses.bountyEscrow,
      topics: encodeEventTopics({
        abi: bountyEscrowEvents,
        eventName: "BountyPosted",
        args: { bountyId: 5n, poster: requester },
      }),
      data: encodeAbiParameters(
        [{ type: "bytes32" }, { type: "uint256" }, { type: "uint64" }],
        [commitment, 1_000_000n, 86400n],
      ),
      transactionHash: topicHash("0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc"),
      logIndex: 1,
      blockNumber: 11n,
      blockHash: topicHash("0xdddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd"),
    },
    {
      address: addresses.paircReputation,
      topics: encodeEventTopics({
        abi: reputationEvents,
        eventName: "OutcomeRecorded",
        args: { agentId: 9n, counterparty: recipient, introCommitment: commitment },
      }),
      data: encodeAbiParameters([{ type: "uint8" }, { type: "bool" }], [0, true]),
      transactionHash: topicHash("0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"),
      logIndex: 0,
      blockNumber: 12n,
      blockHash: topicHash("0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"),
    },
  ];

  const decoded = decodeContractLogs(logs as unknown as import("./chainEvents").ChainLog[], contracts);
  assert.equal(decoded.length, 3);
  assert.equal(decoded[0]?.eventName, "IntroOpened");
  assert.equal(decoded[0]?.args.introId, "7");
  assert.equal(decoded[0]?.args.commitment, commitment);
  assert.equal(decoded[1]?.eventName, "BountyPosted");
  assert.equal(decoded[1]?.args.bountyId, "5");
  assert.equal(decoded[2]?.eventName, "OutcomeRecorded");
  assert.equal(decoded[2]?.args.agentId, "9");
  assert.equal(decoded[2]?.args.outcome, "0");
});

test("decoder ignores unrelated contracts and empty hashes", () => {
  const decoded = decodeContractLogs(
    [
      {
        address: "0x3600000000000000000000000000000000000000",
        topics: [zeroHash],
        data: "0x",
        transactionHash: topicHash("0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"),
        logIndex: 0,
        blockNumber: 1n,
        blockHash: zeroHash,
      },
    ],
    contracts,
  );
  assert.equal(decoded.length, 0);
});

test("upsert intro and bounty events, stay idempotent, and link by commitment", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { sql } = await import("./db");
  const { ingestDecodedEvents, onchainIntroForProposal, onchainBountyForRow, onchainReputationForAgent } =
    await import("./chainIndex");

  const commitment = "0x2222222222222222222222222222222222222222222222222222222222222222";
  await sql(
    "insert into profiles (id,owner_key,display_name,role,offer,seek,wallet,agent_id) values ('chain-a','chain-a','A','','','','0xaaa','11'),('chain-b','chain-b','B','','','','0xbbb','12') on conflict (id) do nothing",
  );
  await sql(
    `insert into proposals (id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,commitment)
     values ('chain-p','chain-a','chain-b',90,90,'','',$1)
     on conflict (id) do nothing`,
    [commitment],
  );
  await sql(
    `insert into bounties (id,owner_key,poster_profile,brief,need_commitment,amount_usdc,status,demo)
     values ('chain-bounty','chain-a','chain-a','Need an indexer',$1,'10','open',false)
     on conflict (id) do nothing`,
    [commitment],
  );

  const opened = {
    contractAddress: addresses.introEscrow.toLowerCase(),
    eventName: "IntroOpened",
    txHash: "0x1010101010101010101010101010101010101010101010101010101010101010",
    logIndex: 0,
    blockNumber: 100,
    blockHash: "0x01",
    args: {
      introId: "42",
      requester: "0xaaa",
      recipient: "0xbbb",
      requesterAgentId: "11",
      recipientAgentId: "12",
      commitment,
      stake: "100000",
      expiresAt: "86400",
    },
  };
  const accepted = {
    ...opened,
    eventName: "IntroAccepted",
    txHash: "0x2020202020202020202020202020202020202020202020202020202020202020",
    logIndex: 1,
    blockNumber: 101,
    args: { introId: "42" },
  };
  const posted = {
    contractAddress: addresses.bountyEscrow.toLowerCase(),
    eventName: "BountyPosted",
    txHash: "0x3030303030303030303030303030303030303030303030303030303030303030",
    logIndex: 0,
    blockNumber: 102,
    blockHash: "0x02",
    args: {
      bountyId: "8",
      poster: "0xaaa",
      needCommitment: commitment,
      amount: "10000000",
      expiresAt: "86400",
    },
  };
  const completed = {
    ...posted,
    eventName: "BountyCompleted",
    txHash: "0x4040404040404040404040404040404040404040404040404040404040404040",
    logIndex: 2,
    blockNumber: 103,
    args: { bountyId: "8", connector: "0xccc", payout: "9900000", fee: "100000" },
  };
  const outcome = {
    contractAddress: addresses.paircReputation.toLowerCase(),
    eventName: "OutcomeRecorded",
    txHash: "0x2020202020202020202020202020202020202020202020202020202020202020",
    logIndex: 3,
    blockNumber: 101,
    blockHash: "0x01",
    args: {
      agentId: "11",
      counterparty: "0xbbb",
      outcome: "0",
      introCommitment: commitment,
      erc8004Posted: true,
    },
  };

  const first = await ingestDecodedEvents([opened, accepted, posted, completed, outcome]);
  assert.equal(first.inserted, 5);
  const second = await ingestDecodedEvents([opened, accepted, posted, completed, outcome]);
  assert.equal(second.inserted, 0);

  const intro = await onchainIntroForProposal("chain-p", commitment);
  assert.equal(intro?.introId, "42");
  assert.equal(intro?.status, "accepted");
  assert.equal(intro?.label, "Accepted · refunded");

  const bounty = await onchainBountyForRow("chain-bounty", commitment);
  assert.equal(bounty?.bountyId, "8");
  assert.equal(bounty?.status, "completed");
  assert.equal(bounty?.payout, "9900000");

  const reputation = await onchainReputationForAgent("11");
  assert.equal(reputation?.accepted, 1);
  assert.equal(reputation?.uniqueCounterparties, 1);

  const linked = await sql<{ proposal_id: string }>("select proposal_id from onchain_intros where intro_id = '42'");
  assert.equal(linked[0]?.proposal_id, "chain-p");
});

test("spam dispute and bounty expiry rebuild from later events", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { ingestDecodedEvents, onchainIntroForProposal, onchainBountyForRow } = await import("./chainIndex");
  const commitment = "0x3333333333333333333333333333333333333333333333333333333333333333";
  await ingestDecodedEvents([
    {
      contractAddress: addresses.introEscrow.toLowerCase(),
      eventName: "IntroOpened",
      txHash: "0x5050505050505050505050505050505050505050505050505050505050505050",
      logIndex: 0,
      blockNumber: 200,
      blockHash: "0x03",
      args: {
        introId: "77",
        requester: "0xabc",
        recipient: "0xdef",
        requesterAgentId: "1",
        recipientAgentId: "2",
        commitment,
        stake: "200000",
        expiresAt: "1",
      },
    },
    {
      contractAddress: addresses.introEscrow.toLowerCase(),
      eventName: "IntroMarkedSpam",
      txHash: "0x6060606060606060606060606060606060606060606060606060606060606060",
      logIndex: 0,
      blockNumber: 201,
      blockHash: "0x04",
      args: { introId: "77", slashedAmount: "100000", refundedAmount: "100000" },
    },
    {
      contractAddress: addresses.introEscrow.toLowerCase(),
      eventName: "SpamDisputed",
      txHash: "0x7070707070707070707070707070707070707070707070707070707070707070",
      logIndex: 0,
      blockNumber: 202,
      blockHash: "0x05",
      args: { introId: "77", requestHash: commitment, validator: "0x123" },
    },
    {
      contractAddress: addresses.introEscrow.toLowerCase(),
      eventName: "SpamDisputeResolved",
      txHash: "0x8080808080808080808080808080808080808080808080808080808080808080",
      logIndex: 0,
      blockNumber: 203,
      blockHash: "0x06",
      args: { introId: "77", upheld: false },
    },
    {
      contractAddress: addresses.bountyEscrow.toLowerCase(),
      eventName: "BountyPosted",
      txHash: "0x9090909090909090909090909090909090909090909090909090909090909090",
      logIndex: 0,
      blockNumber: 204,
      blockHash: "0x07",
      args: {
        bountyId: "9",
        poster: "0xabc",
        needCommitment: commitment,
        amount: "5000000",
        expiresAt: "1",
      },
    },
    {
      contractAddress: addresses.bountyEscrow.toLowerCase(),
      eventName: "BountyExpired",
      txHash: "0xa0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0",
      logIndex: 0,
      blockNumber: 205,
      blockHash: "0x08",
      args: { bountyId: "9" },
    },
  ]);

  const intro = await onchainIntroForProposal("missing", commitment);
  assert.equal(intro?.status, "spam_overturned");
  const bounty = await onchainBountyForRow("missing", commitment);
  assert.equal(bounty?.status, "expired");
});
