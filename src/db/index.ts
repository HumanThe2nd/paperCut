import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://papercut:papercut@localhost:5433/papercut";

const globalForDb = globalThis as unknown as {
  papercutSql?: ReturnType<typeof postgres>;
};

const sql = globalForDb.papercutSql ?? postgres(connectionString, { max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.papercutSql = sql;

export const sqlClient = sql;
export const db = drizzle(sql, { schema });
