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

test("one login per nonce, including concurrent verification", async () => {
  Object.assign(process.env, { NODE_ENV: "test", PAIRC_ORIGIN: "https://pairc.xyz" });
  const { issueNonce, verifySiweLogin } = await import("./siwe");
  const { createSessionCookie, readSessionAddress } = await import("./session");
  const nonce = await issueNonce();
  const host = "pairc.xyz";
  const message = createSiweMessage({
    address: account.address,
    chainId: 5042002,
    domain: host,
    nonce,
    uri: "https://pairc.xyz",
    version: "1",
  });
  const signature = await account.signMessage({ message });
  const login = () => verifySiweLogin({ message, signature, host });
  assert.ok("error" in (await verifySiweLogin({ message, signature, host: "other.example" })));
  const results = await Promise.all([login(), login()]);
  assert.equal(results.filter((r) => "address" in r).length, 1);
  assert.ok("error" in (await login()));
  const cookie = await createSessionCookie(account.address, true);
  for (const flag of ["HttpOnly", "Secure", "SameSite=Lax"]) assert.ok(cookie.includes(flag));
  assert.equal(
    await readSessionAddress(new Request("https://pairc.xyz", { headers: { cookie: cookie.split(";")[0] } })),
    account.address.toLowerCase(),
  );
});

test("scoped read keys rotate and revoke", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { grant, revoke, agentOwner } = await import("./access");
  const owner = "test:owner";
  const first = await grant(owner);
  assert.equal(await agentOwner(first), owner);
  const second = await grant(owner);
  assert.equal(await agentOwner(first), null);
  await revoke(owner);
  assert.equal(await agentOwner(second), null);
});
