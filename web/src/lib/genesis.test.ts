import test from "node:test";
import { encodeEventTopics, encodeAbiParameters, zeroHash, toHex, type Hash, pad } from "viem";
import { ARC_IDENTITY, arcTestnet } from "./chain";
import { registration } from "./portrait";
import assert from "node:assert/strict";
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: "",
  PAIRC_ORIGIN: "https://pairc.xyz",
  VERCEL: "",
  CURSOR_APP_ID: "",
  OPENAI_API_KEY: "",
  PAIRC_RPC_URL: "http://127.0.0.1:11111",
  CHAIN_SYNC_CONFIRMATIONS: "3",
});

test("Genesis requires explicit owner consent, assigns once and closes after 100 real profiles", async (t) => {
  const { sql } = await import("./db");
  const { joinGenesis, membership } = await import("./genesis");
  const { createSessionCookie } = await import("./session");
  const { GET, POST } = await import("../app/api/genesis/route");
  const address = "0x" + "b".repeat(40);
  const owner = "wallet:" + address;
  const { POST: linkAgent } = await import("../app/api/agent/registration/route");
  const { bindRegistration, registeredAgent } = await import("./arcRegistration");
  const proof = (n: number) => ({ tx: toHex(n, { size: 32 }) as Hash, id: String(n - 1) });
  const tx = proof(1).tx;
  const wallet = address as Hash;
  const log = {
    address: ARC_IDENTITY,
    blockHash: zeroHash,
    blockNumber: "0x10",
    logIndex: "0x0",
    transactionIndex: "0x0",
    transactionHash: tx,
    removed: false,
    data: encodeAbiParameters([{ type: "string" }], ["https://pairc.xyz/agents"]),
    topics: encodeEventTopics({ abi: [registration], eventName: "Registered", args: { agentId: 0n, owner: wallet } }),
  };
  const receipt = {
    from: address,
    to: ARC_IDENTITY,
    transactionHash: tx,
    blockHash: zeroHash,
    blockNumber: "0x10",
    status: "0x1",
    logs: [log],
    type: "0x2",
  };
  const rpc: Record<string, unknown> = {
    eth_chainId: toHex(arcTestnet.id),
    eth_blockNumber: "0x15",
    eth_getTransactionReceipt: receipt,
    eth_getBlockByNumber: { hash: zeroHash, number: "0x10", transactions: [] },
    eth_call: pad(wallet),
  };
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    const req = JSON.parse(String(init.body));
    return Response.json({ jsonrpc: "2.0", id: req.id, result: rpc[req.method] });
  });
  const decoded = { ...receipt, status: "success" } as unknown as import("viem").TransactionReceipt;
  assert.equal(registeredAgent(decoded, tx, wallet), 0n);
  for (const changed of [
    { status: "reverted" },
    { to: wallet },
    { transactionHash: zeroHash },
    { logs: [] },
    { logs: [log, log] },
    { logs: [{ ...log, removed: true }] },
    { logs: [{ ...log, address: wallet }] },
    {
      logs: [
        {
          ...log,
          topics: encodeEventTopics({
            abi: [registration],
            eventName: "Registered",
            args: { agentId: 0n, owner: ARC_IDENTITY },
          }),
        },
      ],
    },
  ]) {
    assert.equal(registeredAgent({ ...decoded, ...changed } as typeof decoded, tx, wallet), null);
  }
  const cookie = (await createSessionCookie(address, true)).split(";")[0];
  const url = "https://pairc.xyz/api/genesis";
  const send = (body: object, origin = "https://pairc.xyz", session = cookie) =>
    POST(
      new Request(url, {
        method: "POST",
        headers: { cookie: session, origin, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  const link = (body: object, origin = "https://pairc.xyz") =>
    linkAgent(
      new Request("https://pairc.xyz/api/agent/registration", {
        method: "POST",
        headers: { origin, cookie, "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  const self = () => GET(new Request(url, { headers: { cookie } }));
  const guest = () => GET(new Request(url));
  assert.equal((await send({}, undefined, "")).status, 403); // simulated dev viewer
  process.env.VERCEL = "1"; // hosted identity gate after loading the in-memory test DB
  assert.equal((await send({}, undefined, "")).status, 401);
  assert.equal((await send({}, "https://example.org")).status, 403);
  assert.equal((await (await self()).json()).profile, null);
  const rows = await sql<{ owner_key: string; public_id: string }>(
    `
    insert into profiles(id,owner_key,display_name,role,offer,seek,demo)
    select 'gp'||n,case when n=1 then $1 else 'wallet:0x'||lpad(to_hex(n),40,'0') end,'Test','Builder','Code',
      case when n=104 then '' else 'Design' end,n=103 from generate_series(1,104) n
    returning owner_key,public_id`,
    [owner],
  );
  const claim = (n: number) => joinGenesis(rows[n - 1].owner_key, rows[n - 1].public_id, proof(n));
  const { profile } = await (await self()).json();
  assert.equal(profile, rows[0].public_id);
  assert.equal((await send({ profile })).status, 400);
  assert.equal((await send({ profile: rows[1].public_id, join: true })).status, 409);
  await sql("update profiles set agent_id='19' where id='gp1'");
  assert.equal((await send({ profile, join: true, tx })).status, 409);
  assert.equal(await claim(1), null);
  const request = { profile, link: true, tx };
  assert.equal((await link(request, "https://wrong.example")).status, 403);
  assert.equal((await link({ profile, tx })).status, 400);
  assert.equal((await link({ ...request, profile: rows[1].public_id })).status, 409);
  rpc.eth_chainId = "0x1";
  assert.equal((await link(request)).status, 503);
  rpc.eth_chainId = toHex(arcTestnet.id);
  rpc.eth_blockNumber = "0x10";
  assert.equal((await link(request)).status, 503);
  rpc.eth_blockNumber = "0x15";
  rpc.eth_getTransactionReceipt = { ...receipt, from: ARC_IDENTITY };
  assert.equal((await link(request)).status, 422);
  rpc.eth_getTransactionReceipt = receipt;
  rpc.eth_call = zeroHash;
  assert.equal((await link(request)).status, 422);
  rpc.eth_call = pad(wallet);
  const res = await link(request);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), proof(1));
  assert.equal((await link(request)).status, 200);
  assert.deepEqual((await (await self()).json()).registration, proof(1));
  assert.equal(await bindRegistration(rows[1].owner_key, rows[1].public_id, proof(1)), false);
  assert.equal(await bindRegistration(owner, profile, proof(2)), false);
  assert.equal(
    (await sql<{ n: number | null }>("select pairc_join_genesis($1,$2::uuid) n", [owner, profile]))[0].n,
    null,
  );
  assert.equal((await send({ profile, join: true, tx: zeroHash })).status, 409);
  rpc.eth_call = zeroHash;
  assert.equal((await send({ profile, join: true, tx })).status, 422);
  rpc.eth_call = pad(wallet);
  await sql(
    "update profiles set registration_tx='0x'||lpad(to_hex(substr(id,3)::int),64,'0'),agent_id=(substr(id,3)::int-1)::text where id like 'gp%' and id<>'gp1' and not demo",
  );
  assert.equal(await claim(103), null);
  assert.equal(await claim(104), null);
  assert.equal((await membership(null)).remaining, 100);
  const results = await Promise.all([send({ profile, join: true, tx }), send({ profile, join: true, tx })]);
  for (const response of results) {
    assert.equal(response.status, 200);
    assert.equal((await response.json()).number, 1);
  }
  const { upsertProfile } = await import("./store");
  const saved = await upsertProfile(owner, {
    displayName: "Test",
    role: "Builder",
    offer: "Code",
    seek: "Design",
    locale: "en",
    wallet,
    contact: "",
    agentId: "123",
  });
  assert.equal(saved.agentId, "0");
  assert.deepEqual((await membership(owner)).registration, proof(1));
  const numbers = await Promise.all(Array.from({ length: 101 }, (_, i) => claim(i + 2)));
  assert.deepEqual(
    numbers.filter(Boolean).sort((a, b) => a! - b!),
    Array.from({ length: 99 }, (_, i) => i + 2),
  );
  assert.equal(numbers.filter((n) => n === 0).length, 2);
  const publicResult = await guest();
  assert.match(publicResult.headers.get("cache-control")!, /no-store/);
  assert.deepEqual(await publicResult.json(), {
    capacity: 100,
    remaining: 0,
    number: null,
    profile: null,
    signedIn: false,
    registration: null,
    wallet: null,
    agentId: "",
  });
  assert.equal((await (await send({ profile, join: true, tx })).json()).number, 1);
  const lateAddress = "0x" + "c".repeat(40);
  const lateSession = (await createSessionCookie(lateAddress, true)).split(";")[0];
  const [late] = await sql<{ public_id: string }>(
    "insert into profiles(id,owner_key,display_name,role,offer,seek) values ('late',$1,'Test','Builder','Art','Code') returning public_id",
    ["wallet:" + lateAddress],
  );
  const closed = await send({ profile: late.public_id, join: true }, undefined, lateSession);
  assert.equal(closed.status, 409);
  const lateData = await closed.json();
  assert.equal(lateData.number, null);
  assert.equal(lateData.remaining, 0);
  await assert.rejects(sql("insert into genesis_members(number) values (101)"));
  await assert.rejects(sql("insert into genesis_members(number) values (0)"));
  await sql("delete from profiles where id='gp2'");
  assert.equal((await membership(null)).remaining, 0);
  assert.equal((await membership(owner)).number, 1);
  assert.equal(await bindRegistration("wallet:" + lateAddress, late.public_id, proof(2)), false);
});
