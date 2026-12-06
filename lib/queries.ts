import { q } from "./db";
import { CATEGORIES } from "./constants";
import { currentYear } from "./format";

export type Ride = { id: number; name: string; zone: string; active: boolean; entries: number; spend: number };

export type Entry = {
  id: number;
  entry_date: string;
  ride_id: number | null;
  ride_name: string | null;
  category: string;
  description: string;
  vendor: string;
  po_number: string;
  invoice_number: string;
  amount: number;
  status: string;
  remarks: string;
};

export async function listRides(activeOnly = false): Promise<Ride[]> {
  return q<Ride>(
    `SELECT r.id, r.name, r.zone, r.active,
            COUNT(e.id)::int AS entries, COALESCE(SUM(e.amount),0)::float8 AS spend
       FROM rides r LEFT JOIN cost_entries e ON e.ride_id = r.id
      ${activeOnly ? "WHERE r.active" : ""}
      GROUP BY r.id ORDER BY r.active DESC, r.name`,
  );
}

export async function listVendors(): Promise<string[]> {
  const rows = await q<{ vendor: string }>(
    `SELECT vendor FROM cost_entries WHERE vendor <> '' GROUP BY vendor ORDER BY COUNT(*) DESC, vendor LIMIT 300`,
  );
  return rows.map((r) => r.vendor);
}

export async function listCategories(): Promise<string[]> {
  const rows = await q<{ category: string }>(`SELECT DISTINCT category FROM cost_entries ORDER BY category`);
  const set = new Set<string>(CATEGORIES);
  rows.forEach((r) => set.add(r.category));
  return [...set];
}

export async function listYears(): Promise<number[]> {
  const rows = await q<{ y: number }>(
    `SELECT DISTINCT EXTRACT(YEAR FROM entry_date)::int AS y FROM cost_entries
     UNION SELECT DISTINCT year FROM budgets ORDER BY 1 DESC`,
  );
  const set = new Set(rows.map((r) => r.y));
  set.add(currentYear());
  return [...set].sort((a, b) => b - a);
}

const ENTRY_COLS = `e.id, to_char(e.entry_date,'YYYY-MM-DD') AS entry_date, e.ride_id, r.name AS ride_name,
  e.category, e.description, e.vendor, e.po_number, e.invoice_number, e.amount::float8 AS amount, e.status, e.remarks`;

export type EntryFilters = {
  year?: string;
  month?: string;
  ride?: string;
  category?: string;
  status?: string;
  q?: string;
};

function where(f: EntryFilters) {
  const conds: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    conds.push(sql.replace("?", `$${params.length}`));
  };
  if (f.year) add("EXTRACT(YEAR FROM e.entry_date) = ?", Number(f.year));
  if (f.month) add("EXTRACT(MONTH FROM e.entry_date) = ?", Number(f.month));
  if (f.ride === "none") conds.push("e.ride_id IS NULL");
  else if (f.ride) add("e.ride_id = ?", Number(f.ride));
  if (f.category) add("e.category = ?", f.category);
  if (f.status === "open") conds.push("e.status <> 'Paid'");
  else if (f.status) add("e.status = ?", f.status);
  if (f.q) {
    params.push(`%${f.q}%`);
    const p = `$${params.length}`;
    conds.push(
      `(e.description ILIKE ${p} OR e.vendor ILIKE ${p} OR e.po_number ILIKE ${p} OR e.invoice_number ILIKE ${p} OR e.remarks ILIKE ${p} OR r.name ILIKE ${p})`,
    );
  }
  return { sql: conds.length ? `WHERE ${conds.join(" AND ")}` : "", params };
}

export async function listEntries(f: EntryFilters, page = 1, pageSize = 50) {
  const w = where(f);
  const [{ count, total }] = await q<{ count: number; total: number }>(
    `SELECT COUNT(*)::int AS count, COALESCE(SUM(e.amount),0)::float8 AS total
       FROM cost_entries e LEFT JOIN rides r ON r.id = e.ride_id ${w.sql}`,
    w.params,
  );
  const rows = await q<Entry>(
    `SELECT ${ENTRY_COLS} FROM cost_entries e LEFT JOIN rides r ON r.id = e.ride_id ${w.sql}
      ORDER BY e.entry_date DESC, e.id DESC
      LIMIT ${pageSize} OFFSET ${(Math.max(1, page) - 1) * pageSize}`,
    w.params,
  );
  return { rows, count, total };
}

export async function allEntries(f: EntryFilters) {
  const w = where(f);
  return q<Entry>(
    `SELECT ${ENTRY_COLS} FROM cost_entries e LEFT JOIN rides r ON r.id = e.ride_id ${w.sql}
      ORDER BY e.entry_date, e.id`,
    w.params,
  );
}

export async function getEntry(id: number) {
  const rows = await q<Entry>(
    `SELECT ${ENTRY_COLS} FROM cost_entries e LEFT JOIN rides r ON r.id = e.ride_id WHERE e.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function getBudgets(year: number): Promise<number[]> {
  const rows = await q<{ month: number; amount: number }>(
    `SELECT month, amount::float8 AS amount FROM budgets WHERE year = $1`,
    [year],
  );
  const out = Array(12).fill(0);
  rows.forEach((r) => (out[r.month - 1] = r.amount));
  return out;
}

export type Dashboard = {
  monthlyActual: number[];
  monthlyBudget: number[];
  byCategory: { label: string; value: number }[];
  byRide: { label: string; value: number; id: number | null }[];
  byVendor: { label: string; value: number; count: number }[];
  open: { count: number; amount: number };
  entryCount: number;
};

export async function getDashboard(year: number): Promise<Dashboard> {
  const yr = [year];
  const [monthly, budgets, cats, rides, vendors, open] = await Promise.all([
    q<{ m: number; v: number; n: number }>(
      `SELECT EXTRACT(MONTH FROM entry_date)::int AS m, SUM(amount)::float8 AS v, COUNT(*)::int AS n
         FROM cost_entries WHERE EXTRACT(YEAR FROM entry_date) = $1 GROUP BY 1`,
      yr,
    ),
    getBudgets(year),
    q<{ label: string; value: number }>(
      `SELECT category AS label, SUM(amount)::float8 AS value FROM cost_entries
        WHERE EXTRACT(YEAR FROM entry_date) = $1 GROUP BY 1 ORDER BY 2 DESC`,
      yr,
    ),
    q<{ label: string; value: number; id: number | null }>(
      `SELECT COALESCE(r.name,'(No ride / General)') AS label, r.id, SUM(e.amount)::float8 AS value
         FROM cost_entries e LEFT JOIN rides r ON r.id = e.ride_id
        WHERE EXTRACT(YEAR FROM e.entry_date) = $1 GROUP BY r.id, r.name ORDER BY 3 DESC`,
      yr,
    ),
    q<{ label: string; value: number; count: number }>(
      `SELECT COALESCE(NULLIF(vendor,''),'(No vendor)') AS label, SUM(amount)::float8 AS value, COUNT(*)::int AS count
         FROM cost_entries WHERE EXTRACT(YEAR FROM entry_date) = $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
      yr,
    ),
    q<{ count: number; amount: number }>(
      `SELECT COUNT(*)::int AS count, COALESCE(SUM(amount),0)::float8 AS amount FROM cost_entries
        WHERE EXTRACT(YEAR FROM entry_date) = $1 AND status <> 'Paid'`,
      yr,
    ),
  ]);
  const monthlyActual = Array(12).fill(0);
  let entryCount = 0;
  monthly.forEach((r) => {
    monthlyActual[r.m - 1] = r.v;
    entryCount += r.n;
  });
  return { monthlyActual, monthlyBudget: budgets, byCategory: cats, byRide: rides, byVendor: vendors, open: open[0], entryCount };
}
