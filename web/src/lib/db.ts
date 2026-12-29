import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { migrationFiles, migrationsDir } from "./migrations";

const databaseUrl = process.env.NODE_ENV === "test" ? "" : (process.env.DATABASE_URL?.trim() ?? "");
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const onVercel = (process.env.VERCEL?.trim() ?? "") !== "";
const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
  dbReady?: Promise<void>;
};

export async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    // Hosted schema changes run with the migration role, never the web role.
    if (!published && !onVercel && process.env.NODE_ENV !== "production") await ensurePostgres();
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  const building = process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if ((published || onVercel) && !building) {
    throw new Error("DATABASE_URL is not set");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function ensurePostgres(): Promise<void> {
  cache.dbReady ??= migratePostgres().catch((error: unknown) => {
    cache.dbReady = undefined;
    throw error;
  });
  await cache.dbReady;
}

async function migratePostgres(): Promise<void> {
  const pool = cache.dbPool;
  if (!pool) return;
  const client = await pool.connect();
  try {
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set(
      (await client.query<{ name: string }>("select name from schema_migrations")).rows.map((row) => row.name),
    );
    const dir = await migrationsDir();
    for (const file of (await migrationFiles()).filter((name) => !done.has(name))) {
      await client.query("begin");
      try {
        const onNotice = (notice: { message?: string }) => {
          if (notice.message) console.log(notice.message);
        };
        client.on("notice", onNotice);
        try {
          await client.query(await readFile(path.join(dir, file), "utf8"));
        } finally {
          client.off("notice", onNotice);
        }
        await client.query("insert into schema_migrations (name) values ($1)", [file]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7272741)").catch(() => undefined);
    client.release();
  }
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(
    process.env.NODE_ENV === "production" || process.env.NODE_ENV === "test" ? undefined : ".pglite",
  );
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const dir = await migrationsDir();
    for (const file of (await migrationFiles()).filter((name) => !done.has(name))) {
      const migration = await readFile(path.join(dir, file), "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration, {
          onNotice: (notice) => {
            if (notice.message) console.log(notice.message);
          },
        });
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
