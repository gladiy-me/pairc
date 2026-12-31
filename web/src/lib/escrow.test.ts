import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, parseEventLogs, zeroHash, getAddress } from "viem";
import { escrow, tokenId, participant } from "./escrow";
import { units } from "./money";
import { formatTestUsdc, formatUsdc } from "./format";
import addresses from "./deployments.arc.json";

test("exact USDC ranges and display", () => {
  assert.equal(units("0.100001", "intro"), 100001n);
  assert.equal(units("100000", "bounty"), 100000000000n);
  assert.equal(formatTestUsdc("400"), "400.00 test USDC");
  assert.equal(formatTestUsdc("1000.000001"), "1,000.000001 test USDC");
  assert.equal(formatUsdc("1.000001"), "$1.000001 USDC");
  for (const amount of ["0", "0.999999", "100000.000001", "1.0000001", "2e4", "-1"])
    assert.throws(() => units(amount, "bounty"));
  assert.throws(() => units("1000.000001", "intro"));
  assert.equal(tokenId("0"), 0n);
  assert.throws(() => tokenId("-1"));
  assert.throws(() => participant(addresses.introEscrow, getAddress(addresses.introEscrow)));
});

test("decode both indexed opening events", () => {
  const requester = getAddress(addresses.introEscrow);
  const recipient = getAddress(addresses.bountyEscrow);
  const params = [{ type: "bytes32" }, { type: "uint256" }, { type: "uint64" }] as const;
  const values = [zeroHash, 1000000n, 86400n] as const;
  const logs = [
    {
      topics: encodeEventTopics({ abi: escrow, eventName: "BountyPosted", args: { id: 5n, poster: requester } }),
      data: encodeAbiParameters(params, values),
    },
    {
      topics: encodeEventTopics({ abi: escrow, eventName: "IntroOpened", args: { id: 7n, requester, recipient } }),
      data: encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, ...params], [0n, 1n, ...values]),
    },
  ];
  const events = parseEventLogs({ abi: escrow, logs: logs as unknown as import("viem").Log[] });
  assert.deepEqual(
    events.map((e) => e.args.id),
    [5n, 7n],
  );
});
