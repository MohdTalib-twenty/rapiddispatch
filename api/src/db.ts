import pg from "pg";

// A pool keeps a few database connections open and reuses them
export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ?? "postgres://dispatch:dispatch@localhost:5432/rapiddispatch",
});

// Runs several queries as one unit: either all of them are saved or none
export async function withTransaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release(); // give the connection back to the pool
  }
}
