import assert from "node:assert/strict";
import { test } from "node:test";
import { createSiweMessage } from "viem/siwe";
import { privateKeyToAccount } from "viem/accounts";
import { parseSiweMessage } from "viem/siwe";

const account = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");

test("siwe message is bound to Arc testnet and the request host", async () => {
  const message = createSiweMessage({
    address: account.address,
    chainId: 5042002,
    domain: "pairc.xyz",
    nonce: "abcd1234",
    uri: "https://pairc.xyz",
    version: "1",
    statement: "Sign in to Pairc on Arc Testnet.",
  });
  const parsed = parseSiweMessage(message);
  assert.equal(parsed.chainId, 5042002);
  assert.equal(parsed.domain, "pairc.xyz");
  assert.equal(parsed.address?.toLowerCase(), account.address.toLowerCase());
  const signature = await account.signMessage({ message });
  assert.match(signature, /^0x[a-f0-9]+$/i);
});
