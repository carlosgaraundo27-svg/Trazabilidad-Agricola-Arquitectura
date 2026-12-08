import { readFileSync } from "node:fs";
import pg from "pg";
function parsePort(raw, defaultPort, envName) {
  if (raw === undefined || raw === null || raw === "") return defaultPort;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`${envName} debe ser un puerto TCP válido (1-65535).`);
  return port;
}
function readSecretFile(filePath, envName) {
  const value = readFileSync(filePath, "utf8").trim();
  if (!value) throw new Error(`${envName} está vacío.`);
  return value;
}
export function resolvePostgresConfig(env = process.env) {
  if (env.DATABASE_URL) return { connectionString: env.DATABASE_URL, max: 10 };
  if (env.PGHOST) {
    const password = env.PGPASSWORD_FILE
      ? readSecretFile(env.PGPASSWORD_FILE, "PGPASSWORD_FILE")
      : env.PGPASSWORD;
    if (!env.PGUSER || !env.PGDATABASE || !password)
      throw new Error(
        "Configure PGHOST, PGUSER, PGDATABASE y PGPASSWORD (o PGPASSWORD_FILE).",
      );
    return {
      host: env.PGHOST,
      port: parsePort(env.PGPORT, 5432, "PGPORT"),
      user: env.PGUSER,
      database: env.PGDATABASE,
      password,
      max: 10,
    };
  }
  throw new Error(
    "Configure DATABASE_URL o PGHOST/PGUSER/PGDATABASE (PostgreSQL).",
  );
}
export async function connectDatabase(env = process.env) {
  if (env.DB_MODE === "pglite") {
    if (env.NODE_ENV === "production")
      throw Error("PGlite solo para pruebas/desarrollo.");
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(env.PGLITE_DATA_DIR || "memory://");
    await db.waitReady;
    let queue = Promise.resolve();
    const exclusive = (fn) => {
      const next = queue.then(fn);
      queue = next.catch(() => {});
      return next;
    };
    const query = (text, params) => db.query(text, params);
    return {
      query: (...args) => exclusive(() => query(...args)),
      transaction: (fn) => exclusive(() => db.transaction((tx) => fn(tx))),
      close: () => db.close(),
    };
  }
  const pool = new pg.Pool(resolvePostgresConfig(env));
  return {
    query: (...args) => pool.query(...args),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn(client);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}
