import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
async function migrationsDir() {
  for (const dir of ["migrations", path.join("web", "migrations")]) {
    const files = await readdir(dir).catch(() => []);
    if (files.some((file) => file.endsWith(".sql"))) return dir;
  }
  return "migrations";
}
const dir = await migrationsDir();
const files = (await readdir(dir).catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url });
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      const onNotice = (notice) => {
        if (notice?.message) console.log(notice.message);
      };
      client.on("notice", onNotice);
      try {
        await client.query(await readFile(path.join(dir, file), "utf8"));
      } finally {
        client.off("notice", onNotice);
      }
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
