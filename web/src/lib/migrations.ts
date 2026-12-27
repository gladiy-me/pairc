import { readdir } from "node:fs/promises";
import path from "node:path";

/** Locate SQL migrations in local dev, the Next server, and a traced serverless bundle. */
export async function migrationsDir(): Promise<string> {
  const candidates = [
    path.join(process.cwd(), "migrations"),
    path.join(process.cwd(), "web", "migrations"),
    path.join(process.cwd(), ".next", "server", "migrations"),
  ];
  for (const dir of candidates) {
    const files = await readdir(dir).catch(() => []);
    if (files.some((file) => file.endsWith(".sql"))) return dir;
  }
  throw new Error("migrations directory is missing");
}

export async function migrationFiles(): Promise<string[]> {
  const dir = await migrationsDir();
  return (await readdir(dir)).filter((file) => file.endsWith(".sql")).sort();
}
