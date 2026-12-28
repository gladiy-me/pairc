import test from "node:test";
import assert from "node:assert/strict";
import { encodeEventTopics, encodeAbiParameters, zeroAddress, zeroHash, type Log } from "viem";
import { generate, registeredIds, samples, registration } from "./portrait";
import { ARC_IDENTITY } from "./chain";
test("portrait identity is repeatable and isolated from demos", () => {
  const first = samples[0];
  assert.deepEqual(generate(first), generate({ ...first, id: "0" + first.id }));
  assert.notDeepEqual(generate(first), generate({ ...first, demo: false }));
  assert.notDeepEqual(generate(first), generate({ ...first, id: "0" }));
  assert.notDeepEqual(generate(first), generate({ ...first, tx: zeroHash }));
  assert.equal(new Set(samples.map((o) => generate(o).seed)).size, samples.length);
});
test("receipt filter accepts multiple registrations including token zero only from the Arc registry", () => {
  const log = (agentId: bigint): Log<bigint, number, false> =>
    ({
      address: ARC_IDENTITY,
      topics: encodeEventTopics({
        abi: [registration],
        eventName: "Registered",
        args: { agentId, owner: zeroAddress },
      }),
      data: encodeAbiParameters([{ type: "string" }], [""]),
      blockHash: zeroHash,
      blockNumber: 1n,
      transactionHash: zeroHash,
      transactionIndex: 0,
      logIndex: 0,
      removed: false,
    }) as Log<bigint, number, false>;
  const logs = [log(0n), log(42n), { ...log(1n), address: zeroAddress }, { ...log(3n), removed: true }];
  assert.deepEqual(registeredIds({ logs, status: "success" }), ["0", "42"]);
  assert.deepEqual(registeredIds({ logs, status: "reverted" }), []);
});
