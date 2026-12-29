import test from "node:test";
import assert from "node:assert/strict";
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: "",
  PAIRC_ORIGIN: "https://pairc.xyz",
  VERCEL: "",
  CURSOR_APP_ID: "",
  OPENAI_API_KEY: "",
});

test("Genesis requires explicit owner consent, assigns once and closes after 100 real profiles", async () => {
  const { sql } = await import("./db");
  const { joinGenesis, membership } = await import("./genesis");
  const { createSessionCookie } = await import("./session");
  const { GET, POST } = await import("../app/api/genesis/route");
  const address = "0x" + "b".repeat(40);
  const owner = "wallet:" + address;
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
    select 'gp'||n,case when n=1 then $1 else 'g'||n end,'Test','Builder','Code',
      case when n=104 then '' else 'Design' end,n=103 from generate_series(1,104) n
    returning owner_key,public_id`,
    [owner],
  );
  const claim = (n: number) => joinGenesis(rows[n - 1].owner_key, rows[n - 1].public_id);
  const { profile } = await (await self()).json();
  assert.equal(profile, rows[0].public_id);
  assert.equal((await send({ profile })).status, 400);
  assert.equal((await send({ profile: rows[1].public_id, join: true })).status, 409);
  assert.equal(await claim(103), null);
  assert.equal(await claim(104), null);
  assert.equal((await membership(null)).remaining, 100);
  const results = await Promise.all([send({ profile, join: true }), send({ profile, join: true })]);
  for (const response of results) {
    assert.equal(response.status, 200);
    assert.equal((await response.json()).number, 1);
  }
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
  });
  assert.equal((await (await send({ profile, join: true })).json()).number, 1);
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
});
