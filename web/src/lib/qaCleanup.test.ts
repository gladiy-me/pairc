import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

test("qa cleanup deletes only named test profiles and their dependent rows", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { sql } = await import("./db");
  await sql(
    `insert into profiles (id,owner_key,display_name,role,offer,seek) values
      ('qa-builder','qa:builder','Test Builder','Founder','builds','needs'),
      ('qa-marketer','qa:marketer','Test Marketer','Growth','markets','needs'),
      ('qa-throw','qa:throw','QA Throwaway 7','Founder','throws','needs'),
      ('qa-keep','qa:keep','Keep Builder','Founder','keeps','needs'),
      ('qa-wild','qa:wild','QA ThrowXway','Founder','keeps','needs'),
      ('qa-real','qa:real','Real Builder','Founder','ships','needs')`,
  );
  await sql("insert into reputation (profile_id) values ('qa-builder'),('qa-real')");
  await sql(
    "insert into proposals (id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,commitment) values ('qa-p','qa-builder','qa-real',80,80,'builder reason','real reason','qa-hash')",
  );
  await sql(
    "insert into agent_tokens (id,owner_key,name,digest) values ('qa-token','qa:builder','QA','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')",
  );
  await sql(
    "insert into agent_token_calls (id,token_id,owner_key,tool,ok) values ('qa-call','qa-token','qa:builder','pairc_get_profile',true)",
  );
  await sql("insert into matching_limits (owner_key,window_start,hits) values ('qa:builder', now(), 1), ('qa:real', now(), 1)");

  const migration = await readFile(path.join(process.cwd(), "migrations", "011_qa_cleanup.sql"), "utf8");
  await sql(migration);
  await sql(migration);

  const remaining = await sql<{ id: string }>("select id from profiles where id like 'qa-%' order by id");
  assert.deepEqual(
    remaining.map((row) => row.id),
    ["qa-keep", "qa-real", "qa-wild"],
  );
  assert.equal((await sql("select id from proposals where id='qa-p'")).length, 0);
  assert.equal((await sql("select id from agent_tokens where id='qa-token'")).length, 0);
  assert.equal((await sql("select id from agent_token_calls where id='qa-call'")).length, 0);
  assert.equal((await sql("select profile_id from reputation where profile_id='qa-builder'")).length, 0);
  assert.equal((await sql("select profile_id from reputation where profile_id='qa-real'")).length, 1);
  assert.equal((await sql("select owner_key from matching_limits where owner_key='qa:real'")).length, 1);
  assert.match(migration, /raise notice 'qa cleanup profiles=%'/);
  assert.match(migration, /raise notice 'qa cleanup sessions=0'/);
});
