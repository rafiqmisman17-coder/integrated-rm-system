import { Pool } from "pg";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS lines (
  id        SERIAL PRIMARY KEY,
  code      TEXT NOT NULL UNIQUE,
  name      TEXT NOT NULL,
  section   TEXT NOT NULL CHECK (section IN ('ride','r494')),
  engineer  TEXT NOT NULL DEFAULT '',
  capex     NUMERIC(16,2),
  sort      INTEGER NOT NULL DEFAULT 0,
  active    BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS fiscal_years (
  year           INTEGER PRIMARY KEY,
  report_month   INTEGER NOT NULL DEFAULT 1 CHECK (report_month BETWEEN 1 AND 12),
  budget_status  TEXT NOT NULL DEFAULT 'draft',
  note           TEXT NOT NULL DEFAULT '',
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per line per month: the phased budget and the keyed-in actual.
CREATE TABLE IF NOT EXISTS monthly (
  line_id  INTEGER NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  year     INTEGER NOT NULL,
  month    INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  budget   NUMERIC(16,2) NOT NULL DEFAULT 0,
  actual   NUMERIC(16,2),
  PRIMARY KEY (line_id, year, month)
);

CREATE TABLE IF NOT EXISTS line_remarks (
  line_id  INTEGER NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  year     INTEGER NOT NULL,
  remarks  TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (line_id, year)
);

CREATE TABLE IF NOT EXISTS work_items (
  id             SERIAL PRIMARY KEY,
  line_id        INTEGER NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  year           INTEGER NOT NULL,
  seq            INTEGER NOT NULL DEFAULT 0,
  description    TEXT NOT NULL DEFAULT '',
  type           TEXT NOT NULL DEFAULT '',
  qty            TEXT NOT NULL DEFAULT '',
  planned_month  TEXT NOT NULL DEFAULT '',
  gl             TEXT NOT NULL DEFAULT '',
  budget         NUMERIC(16,2),
  budget_text    TEXT NOT NULL DEFAULT '',
  justification  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS work_items_line_year ON work_items(line_id, year);

CREATE TABLE IF NOT EXISTS commentary (
  line_id  INTEGER NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  year     INTEGER NOT NULL,
  month    INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  text     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (line_id, year, month)
);

-- Revenue in RM'000, as in the finance report.
CREATE TABLE IF NOT EXISTS revenue (
  year    INTEGER NOT NULL,
  month   INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  metric  TEXT NOT NULL,
  amount  NUMERIC(16,2),
  PRIMARY KEY (year, month, metric)
);

CREATE TABLE IF NOT EXISTS cost_centres (
  code       TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  sort       INTEGER NOT NULL DEFAULT 0,
  linked494  BOOLEAN NOT NULL DEFAULT FALSE
);

-- Purchase requests raised for a ride, tracked per financial year.
CREATE TABLE IF NOT EXISTS pr_items (
  id          SERIAL PRIMARY KEY,
  line_id     INTEGER NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  year        INTEGER NOT NULL,
  pr_number   TEXT NOT NULL DEFAULT '',
  title       TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'Pending',
  po_number   TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pr_items_line_year ON pr_items(line_id, year);

-- Purchase request line items (the PR form: material, qty, cost, PR no., justification) per ride.
CREATE TABLE IF NOT EXISTS pr_lines (
  id           SERIAL PRIMARY KEY,
  line_id      INTEGER NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  year         INTEGER NOT NULL,
  material_no  TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  qty          NUMERIC(14,3),
  uom          TEXT NOT NULL DEFAULT '',
  stock_bal    TEXT NOT NULL DEFAULT '',
  unit_cost    NUMERIC(16,2),
  pr_number    TEXT NOT NULL DEFAULT '',
  remark       TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pr_lines_line_year ON pr_lines(line_id, year);

-- Weekly "support needed" items (weeks run Saturday to Friday). Open items carry forward until closed.
CREATE TABLE IF NOT EXISTS weekly_issues (
  id          SERIAL PRIMARY KEY,
  week_start  DATE NOT NULL,
  line_id     INTEGER REFERENCES lines(id) ON DELETE SET NULL,
  issue       TEXT NOT NULL DEFAULT '',
  support     TEXT NOT NULL DEFAULT '',
  owner       TEXT NOT NULL DEFAULT '',
  due         TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'Open',
  closed_week DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS weekly_issues_week ON weekly_issues(week_start);

-- Engineer explanations of budget variances, per line per reporting month.
CREATE TABLE IF NOT EXISTS variance_notes (
  line_id      INTEGER NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  year         INTEGER NOT NULL,
  month        INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  reason       TEXT NOT NULL DEFAULT '',
  explanation  TEXT NOT NULL DEFAULT '',
  expected     TEXT NOT NULL DEFAULT '',
  impact       TEXT NOT NULL DEFAULT '',
  impact_note  TEXT NOT NULL DEFAULT '',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (line_id, year, month)
);

CREATE TABLE IF NOT EXISTS cc_actuals (
  cc_code  TEXT NOT NULL REFERENCES cost_centres(code) ON DELETE CASCADE,
  year     INTEGER NOT NULL,
  month    INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  amount   NUMERIC(16,2),
  PRIMARY KEY (cc_code, year, month)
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
        const { applySeeds } = await import("./seed");
        await applySeeds(client);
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
