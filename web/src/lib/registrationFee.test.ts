import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeFunctionData, toHex, type PublicClient } from "viem";
import { ARC_IDENTITY, arcTestnet } from "./chain";
import { identityRegistryAbi } from "./identity";
import { canContinue, checkRegistration, failureKind, gasAmount, registrationData } from "./registrationFee";

const address = "0x0000000000000000000000000000000000000001";
const maximum = 4693708000000000n;

function stub(balance: bigint, overrides: Record<string, unknown> = {}) {
  const request = { account: address, to: ARC_IDENTITY, data: registrationData };
  return {
    getChainId: async () => arcTestnet.id,
    getBalance: async (args: unknown) => {
      assert.deepEqual(args, { address });
      return balance;
    },
    getGasPrice: async () => 25000000000n,
    estimateFeesPerGas: async () => ({ maxFeePerGas: 29000000000n, maxPriorityFeePerGas: 5000000000n }),
    estimateGas: async (args: unknown) => {
      assert.deepEqual(args, request);
      return 134876n;
    },
    call: async (args: unknown) => {
      assert.deepEqual(args, request);
      return { data: toHex(123n, { size: 32 }) };
    },
    ...overrides,
  } as unknown as PublicClient;
}

test("registration simulates the exact ERC-8004 call and quotes native USDC gas in 18 decimals", async () => {
  const decoded = decodeFunctionData({ abi: identityRegistryAbi, data: registrationData });
  assert.equal(decoded.functionName, "register");
  assert.deepEqual(decoded.args, ["https://pairc.xyz/agents"]);
  const { quote, issue } = await checkRegistration(stub(maximum), address);
  assert.equal(issue, undefined);
  assert.ok(quote);
  assert.equal(gasAmount(quote.fee), "0.0033719 test USDC");
  assert.equal(gasAmount(quote.balance), "0.004693708 test USDC");
  assert.equal(quote.maximum, maximum);
  assert.equal(quote.limits.gas, 161852n);
  assert.equal(quote.limits.maxFeePerGas * quote.limits.gas, maximum);
});

test("zero and low balances stop before wallet consent, including a one-unit shortfall", async () => {
  const ready = await checkRegistration(stub(maximum), address);
  for (const balance of [0n, 1000000000000000n, maximum - 1n]) {
    const low = await checkRegistration(stub(balance), address);
    assert.equal(low.issue, "funds");
    assert.equal(low.quote?.balance, balance);
    assert.equal(canContinue(ready, low), false);
    assert.equal(canContinue(low, ready), false);
  }
});

test("a fresh review is required for another account, a higher cap or an interrupted check", async () => {
  const ready = await checkRegistration(stub(maximum), address);
  const increased = await checkRegistration(stub(maximum * 2n, { estimateGas: async () => 140000n }), address);
  assert.equal(canContinue(undefined, ready), false);
  assert.equal(canContinue(ready, ready), true);
  assert.equal(canContinue(ready, increased), false);
  assert.equal(canContinue(increased, ready), true);
  assert.equal(canContinue(ready, { ...ready, address: "0x02" }), false);
  assert.equal(canContinue(ready, { address, issue: "rpc" }), false);
});

test("wrong chain, empty contract response, contract revert and RPC failure are distinct", async () => {
  const run = async (overrides: Record<string, unknown>) =>
    (await checkRegistration(stub(maximum, overrides), address)).issue;
  assert.equal(await run({ getChainId: async () => 1 }), "network");
  assert.equal(await run({ call: async () => ({ data: "0x" }) }), "contract");
  assert.equal(
    await run({
      call: async () => {
        throw Error("execution reverted");
      },
    }),
    "contract",
  );
  assert.equal(
    await run({
      getGasPrice: async () => {
        throw Error("timeout");
      },
    }),
    "rpc",
  );
  assert.equal(await run({ estimateGas: async () => 0n }), "rpc");
});

test("wallet errors do not imply an empty balance just because estimation failed", () => {
  assert.equal(failureKind(Error("Gas estimation failed. Try again later"), "wallet"), "estimate");
  assert.equal(failureKind({ cause: { code: 4001 } }, "wallet"), "rejected");
  assert.equal(failureKind({ cause: { details: "gas required exceeds allowance (0)" } }, "wallet"), "funds");
  assert.equal(failureKind({ cause: { name: "HttpRequestError" } }, "wallet"), "rpc");
  assert.equal(failureKind({ name: "InsufficientFundsError" }, "wallet"), "funds");
  assert.equal(failureKind(Error("unknown wallet error"), "wallet"), "wallet");
});
