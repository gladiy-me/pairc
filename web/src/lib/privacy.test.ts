import assert from "node:assert/strict";
import test from "node:test";

Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: "",
  OPENAI_API_KEY: "",
  PAIRC_ORIGIN: "https://pairc.xyz",
  VERCEL: "",
  CURSOR_APP_ID: "",
});
const address = "0x" + "a".repeat(40);
const request = (cookie: string) =>
  new Request("https://pairc.xyz/api/me", { headers: { cookie: cookie.split(";")[0] } });
test("session IDs are opaque and both current and all-device revocations are enforced", async () => {
  const { createSessionCookie, readSessionAddress, revokeSession } = await import("./session");
  const one = await createSessionCookie(address, true),
    two = await createSessionCookie(address, true);
  assert.ok(one !== two && !one.includes(address));
  const peer = request(await createSessionCookie("0x" + "b".repeat(40), true));
  assert.ok(await revokeSession(request(one)));
  assert.equal(await readSessionAddress(request(one)), null);
  assert.equal(await readSessionAddress(request(two)), address);
  const third = request(await createSessionCookie(address, true));
  assert.ok(await revokeSession(request(two), true));
  assert.equal(await readSessionAddress(request(two)), null);
  assert.equal(await readSessionAddress(third), null);
  assert.ok(await readSessionAddress(peer));
  const { securityFeed } = await import("./security");
  const log = await securityFeed("wallet:" + address);
  assert.ok(log.some((e) => e.kind === "logout_all"));
  assert.ok(!JSON.stringify(log).includes(address));
});
test("contact encryption binds to the account and storage is not plaintext", async () => {
  const { sealContact, openContact } = await import("./contact");
  const value = "member@example.invalid",
    a = sealContact("member", value);
  assert.notEqual(a, sealContact("member", value));
  assert.equal(openContact("member", a), value);
  assert.throws(() => openContact("other", a));
  assert.throws(() => openContact("member", a.slice(0, -5)));
  const { upsertProfile } = await import("./store");
  const { sql } = await import("./db");
  await upsertProfile("encrypted", {
    displayName: "Example",
    role: "Tester",
    offer: "a",
    seek: "b",
    wallet: "",
    locale: "en",
    contact: value,
  });
  const [row] = await sql<{ contact: string; sealed_contact: string }>(
    "select contact,sealed_contact from profiles where owner_key='encrypted'",
  );
  assert.equal(row.contact, "");
  assert.ok(!row.sealed_contact.includes(value));
  assert.equal(openContact("encrypted", row.sealed_contact), value);
});
test("pending API and MCP omit identity, a delegated yes is only interest and edits require fresh consent", async () => {
  const { upsertProfile, inboxFor, respond, approveContact, postBounty } = await import("./store");
  const { discoveryFor, searchFor, decideSuggestion } = await import("./discovery");
  const { callMcpTool } = await import("./mcpTools");
  const { createSessionCookie } = await import("./session");
  const { GET: inbox } = await import("../app/api/inbox/route");
  const { GET: board } = await import("../app/api/bounties/route");
  const { GET: reputation } = await import("../app/api/reputation/route");
  const x = "wallet:" + address,
    y = "wallet:0x" + "b".repeat(40);
  const a = {
    displayName: "Alice Park",
    role: "Founder",
    offer: "Wallet payments",
    seek: "UX design",
    wallet: address,
    contact: "alice@example.org",
    locale: "en" as const,
  };
  const b = {
    ...a,
    displayName: "Bob Drew",
    wallet: y.slice(7),
    offer: a.seek,
    seek: a.offer,
    contact: "bob@example.org",
  };
  const profile = await upsertProfile(x, a);
  await upsertProfile(y, b);
  assert.ok(profile.publicId && !profile.publicId.includes(address));
  await searchFor(x);
  const [card] = (await discoveryFor(x)).suggestions;
  assert.ok(await decideSuggestion(x, card.id, "request"));
  const req = request(await createSessionCookie(b.wallet, true));
  const contents = await (await inbox(req)).json();
  const row = contents.items[0];
  const principal = { ownerKey: y, tokenId: "example", allowRespond: true };
  const mcp = await callMcpTool(principal, "pairc_list_inbox", {});
  for (const value of [contents, mcp]) {
    const json = JSON.stringify(value);
    for (const secret of [a.displayName, a.contact, x, address, profile.publicId!, "ownerKey", "sealed_contact"])
      assert.ok(!json.includes(secret));
  }
  await callMcpTool(principal, "pairc_respond_intro", { introId: row.id, answer: "yes" });
  assert.equal((await inboxFor(x))[0].revealedContact, null);
  assert.ok((await inboxFor(y))[0].agentInterested);
  await respond(y, row.id, "accepted");
  assert.equal((await inboxFor(x))[0].revealedContact, b.contact);
  await upsertProfile(y, { ...b, contact: "changed@example.org" });
  assert.equal((await inboxFor(x))[0].revealedContact, null);
  await approveContact(y, row.id);
  assert.equal((await inboxFor(x))[0].revealedContact, "changed@example.org");
  await postBounty(x, "Need a UX designer", "25");
  for (const res of [await board(req), await reputation(req)]) {
    assert.equal(res.status, 200);
    const text = await res.text();
    for (const key of [address, "ownerKey", a.displayName, a.contact]) assert.ok(!text.includes(key));
  }
});
test("external AI needs bilateral opt-in and private fields are stripped", async () => {
  const { upsertProfile } = await import("./store");
  const { searchFor } = await import("./discovery");
  const { privateText } = await import("./privateText");
  const a = {
    displayName: "Mira",
    role: "Member",
    offer: "coffee roaster",
    seek: "vanilla beans",
    wallet: "",
    contact: "",
    locale: "en" as const,
    externalAI: true,
  };
  const b = { ...a, offer: a.seek, seek: a.offer, externalAI: false };
  await upsertProfile("coffee", a);
  await upsertProfile("vanilla", b);
  let calls = 0;
  const model = {
    name: "llm",
    async score() {
      calls++;
      return { score: 90, provider: "llm" as const, rationale: "A related topic", wouldAccept: true };
    },
  };
  await searchFor("coffee", model);
  assert.equal(calls, 0);
  await upsertProfile("vanilla", { ...b, externalAI: true });
  await searchFor("coffee", model);
  assert.equal(calls, 2);
  await upsertProfile("vanilla", b);
  await searchFor("coffee", model);
  assert.equal(calls, 2);
  assert.doesNotMatch(
    privateText("Mira @handle a@example.org " + address + " +1 555 555 1122 https://example.com", "Mira"),
    /Mira|handle|example|555|0x/,
  );
});
test("rate limits are shared across parallel requests and isolated between members", async () => {
  const { withinLimit } = await import("./security");
  const result = await Promise.all(Array.from({ length: 6 }, () => withinLimit("owner", "test", 3)));
  assert.equal(result.filter(Boolean).length, 3);
  assert.ok(await withinLimit("peer", "test", 3));
});
