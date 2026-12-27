import { test } from "node:test";
import assert from "node:assert/strict";

test("one decision and one reputation update per real intro", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { sql } = await import("./db");
  const { respond } = await import("./store");
  const { allowMatch } = await import("./quota");
  const allowed = await Promise.all(Array.from({ length: 7 }, () => allowMatch("alice")));
  assert.equal(allowed.filter(Boolean).length, 5);
  assert.ok(await allowMatch("bob"));
  await sql(
    "insert into profiles (id,owner_key,display_name,role,offer,seek) values ('a','alice','Alice','','',''),('b','bob','Bob','','','')",
  );
  await sql(
    "insert into proposals (id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,commitment) values ('p','a','b',90,90,'','','hash')",
  );
  const result = await Promise.allSettled([respond("alice", "p", "accepted"), respond("alice", "p", "accepted")]);
  assert.equal(
    result.filter((r) => r.status === "fulfilled").length,
    1,
    JSON.stringify(result.map((r) => (r.status === "rejected" ? String(r.reason) : "ok"))),
  );
  assert.deepEqual(await sql("select accepted,unique_counterparties from reputation where profile_id='b'"), [
    { accepted: 1, unique_counterparties: 1 },
  ]);
});
