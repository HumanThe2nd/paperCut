import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import path from "node:path";
import * as schema from "./schema";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/papercut";

const globalForDb = globalThis as unknown as {
  papercutSql?: ReturnType<typeof postgres>;
};

const sql = globalForDb.papercutSql ?? postgres(connectionString, {
  max: 10,
  ...(process.env.DB_SOCKET ? { host: process.env.DB_SOCKET } : {}),
});
if (process.env.NODE_ENV !== "production") globalForDb.papercutSql = sql;

export const sqlClient = sql;
export const db = drizzle(sql, { schema });

let migrationPromise: Promise<void> | null = null;

export function ensureMigrations() {
  if (!migrationPromise) {
    migrationPromise = migrate(db, { migrationsFolder: path.resolve(process.cwd(), "drizzle") });
  }
  return migrationPromise;
}
