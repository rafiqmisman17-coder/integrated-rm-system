import { Pool } from "pg";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS rides (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  zone        TEXT NOT NULL DEFAULT '',
  active      BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cost_entries (
  id              SERIAL PRIMARY KEY,
  entry_date      DATE NOT NULL,
  ride_id         INTEGER REFERENCES rides(id) ON DELETE SET NULL,
  category        TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  vendor          TEXT NOT NULL DEFAULT '',
  po_number       TEXT NOT NULL DEFAULT '',
  invoice_number  TEXT NOT NULL DEFAULT '',
  amount          NUMERIC(14,2) NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'Pending',
  remarks         TEXT NOT NULL DEFAULT '',
  is_demo         BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cost_entries_date_idx ON cost_entries(entry_date);
CREATE INDEX IF NOT EXISTS cost_entries_ride_idx ON cost_entries(ride_id);

CREATE TABLE IF NOT EXISTS budgets (
  year     INTEGER NOT NULL,
  month    INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  amount   NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_demo  BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (year, month)
);
`;

type G = { _rmPool?: Pool; _rmSchema?: Promise<void> };
const g = globalThis as unknown as G;

// Vercel's Neon integration sets DATABASE_URL; older Vercel Postgres projects use POSTGRES_URL.
function connectionString() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
}

export function hasDatabaseUrl() {
  return Boolean(connectionString());
}

export function pool(): Pool {
  if (!g._rmPool) {
    const cs = connectionString();
    if (!cs) throw new Error("DATABASE_URL is not set. Add it in Vercel → Settings → Environment Variables.");
    const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/.test(cs) || cs.includes("host=/");
    const hasSslMode = /sslmode=/i.test(cs);
    g._rmPool = new Pool({
      connectionString: cs,
      max: 5,
      ...(hasSslMode ? {} : { ssl: isLocal ? false : { rejectUnauthorized: true } }),
    });
  }
  return g._rmPool;
}

/** Creates the tables on first use, so a fresh database needs no manual setup. */
export function ensureSchema(): Promise<void> {
  if (!g._rmSchema) {
    g._rmSchema = (async () => {
      const client = await pool().connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(724519)");
        await client.query(SCHEMA_SQL);
        await client.query("COMMIT");
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    })().catch((e) => {
      g._rmSchema = undefined;
      throw e;
    });
  }
  return g._rmSchema;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function q<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  const r = await pool().query(text, params);
  return r.rows as T[];
}

export async function tx<T>(fn: (run: typeof q) => Promise<T>): Promise<T> {
  await ensureSchema();
  const client = await pool().connect();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const run = async <R = any>(text: string, params: unknown[] = []) =>
    (await client.query(text, params)).rows as R[];
  try {
    await client.query("BEGIN");
    const out = await fn(run as typeof q);
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
