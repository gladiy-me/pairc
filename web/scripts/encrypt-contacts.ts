import pg from "pg";
import { sealContact, openContact } from "../src/lib/contact";

// Deliberately separate from build and schema migrations. Requires the operator to opt in.
async function run() {
  if (!process.env.DATABASE_URL || process.env.NODE_ENV === "test") throw Error();
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const apply = process.argv.includes("--apply");
    const count = async () =>
      (await db.query("select count(*)::int as remaining from profiles where not demo and contact<>''")).rows[0]
        .remaining;
    console.log("Legacy contacts", await count());
    if (!apply) return;
    for (;;) {
      await db.query("begin");
      try {
        const { rows } = await db.query(
          "select id,owner_key,contact,sealed_contact from profiles where not demo and contact<>'' order by id limit 50 for update",
        );
        for (const row of rows) {
          const encrypted = row.sealed_contact || sealContact(row.owner_key, row.contact);
          if (openContact(row.owner_key, encrypted) !== row.contact) throw Error();
          const result = await db.query(
            "update profiles set sealed_contact=$1,contact='' where id=$2 returning sealed_contact",
            [encrypted, row.id],
          );
          if (openContact(row.owner_key, result.rows[0].sealed_contact) !== row.contact) throw Error();
        }
        await db.query("commit");
        if (!rows.length) break;
      } catch {
        await db.query("rollback");
        throw Error();
      }
    }
    console.log("Legacy contacts remaining", await count());
  } finally {
    await db.end();
  }
}
run().catch(() => {
  console.error("Contact migration stopped. Verify the database, schema and key before resuming.");
  process.exitCode = 1;
});
