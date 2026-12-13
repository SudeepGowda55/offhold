import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Pool, type PoolClient, type QueryResultRow } from "pg";

const globalForPool = globalThis as unknown as { offholdPool?: Pool; offholdReady?: Promise<void> };

function pool(): Pool {
  if (!globalForPool.offholdPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    globalForPool.offholdPool = new Pool({
      connectionString: url,
      max: 3,
      ssl: /localhost|127\.0\.0\.1|\/tmp/.test(url) ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalForPool.offholdPool;
}

function ready(): Promise<void> {
  globalForPool.offholdReady ??= pool()
    .query(readFileSync(join(process.cwd(), "db/schema.sql"), "utf8"))
    .then(() => undefined)
    .catch((err) => {
      globalForPool.offholdReady = undefined;
      throw err;
    });
  return globalForPool.offholdReady;
}

export async function sql<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  await ready();
  return (await pool().query<T>(text, params)).rows;
}

export async function tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const out = await fn(client);
    await client.query("COMMIT");
    return out;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
