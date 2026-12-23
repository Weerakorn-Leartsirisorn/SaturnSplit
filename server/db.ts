import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

function normalizeDatabaseUrl(value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isLocalDatabaseHost(connectionString: string): boolean {
  try {
    const hostname = new URL(connectionString).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return /localhost|127\.0\.0\.1/.test(connectionString);
  }
}

function postgresPoolConfig(connectionString: string): pg.PoolConfig {
  const onVercel = Boolean(process.env.VERCEL);
  const local = isLocalDatabaseHost(connectionString);
  const sslDisabled = /(?:\?|&)sslmode=disable(?:&|$)/i.test(connectionString);
  const config: pg.PoolConfig = {
    connectionString,
    max: onVercel ? 1 : 5,
    idleTimeoutMillis: onVercel ? 10_000 : 30_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: onVercel,
  };
  // Neon and other hosted Postgres require TLS. Local Postgres keeps SSL off unless the URL asks for it.
  if (!local && !sslDisabled) {
    config.ssl = true;
  }
  return config;
}

const databaseUrl = normalizeDatabaseUrl(process.env.DATABASE_URL);
const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const onVercel = Boolean(process.env.VERCEL);
const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<PGlite> };

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool(postgresPoolConfig(databaseUrl));
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if ((published || onVercel) && !building) {
    throw new Error(
      onVercel
        ? "DATABASE_URL is not set: add the Neon connection string in the Vercel project environment"
        : "DATABASE_URL is not set: declare the database in cursor-app.json and publish again",
    );
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
