import assert from "node:assert/strict";
import { test } from "node:test";

test("seed refresh scores only proposals that are missing rationales", async () => {
  Object.assign(process.env, { NODE_ENV: "test" });
  const { sql } = await import("./db");
  const { refreshMissingProposalScores } = await import("./store");
  await sql(
    "insert into profiles (id,owner_key,display_name,role,offer,seek) values ('keep-a','keep:a','Maya','Founder','mobile wallet app on Arc','mobile growth marketer for app launch'),('keep-b','keep:b','Leo','Growth','mobile growth marketer and app launch','developer building a mobile wallet app')",
  );
  await sql(
    "insert into proposals (id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,provider_a,provider_b,commitment) values ('keep-p','keep-a','keep-b',90,91,'keep rationale a','keep rationale b','llm','llm','hash')",
  );
  await sql(
    "insert into proposals (id,profile_a,profile_b,score_a,score_b,rationale_a,rationale_b,commitment) values ('miss-p','keep-a','keep-b',0,0,'','','hash-miss')",
  );
  const scored = await refreshMissingProposalScores();
  assert.ok(scored >= 1);
  const [kept] = await sql<{ rationale_a: string; provider_a: string }>("select rationale_a, provider_a from proposals where id='keep-p'");
  const [filled] = await sql<{ rationale_a: string; provider_a: string }>("select rationale_a, provider_a from proposals where id='miss-p'");
  assert.equal(kept?.rationale_a, "keep rationale a");
  assert.equal(kept?.provider_a, "llm");
  assert.ok((filled?.rationale_a || "").length > 0);
  assert.equal(filled?.provider_a, "mock");
  await refreshMissingProposalScores();
  const [keptAgain] = await sql<{ rationale_a: string; rationale_b: string }>(
    "select rationale_a, rationale_b from proposals where id='keep-p'",
  );
  const [filledAgain] = await sql<{ rationale_a: string }>("select rationale_a from proposals where id='miss-p'");
  assert.equal(keptAgain?.rationale_a, "keep rationale a");
  assert.equal(keptAgain?.rationale_b, "keep rationale b");
  assert.equal(filledAgain?.rationale_a, filled?.rationale_a);
});
