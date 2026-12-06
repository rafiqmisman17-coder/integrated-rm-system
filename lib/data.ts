import { q } from "./db";
import { currentYear } from "./format";

export type Status = "Over budget" | "Above plan" | "On track" | "No budget" | "–";

export type LineRow = {
  id: number;
  code: string;
  name: string;
  section: "ride" | "r494";
  engineer: string;
  capex: number | null;
  sort: number;
  active: boolean;
  budget: number[];
  actual: (number | null)[];
  remarks: string;
  workTotal: number;
  workCount: number;
  // derived
  fyBudget: number;
  ytdPlan: number;
  ytdActual: number;
  fyActual: number;
  balance: number;
  util: number | null;
  status: Status;
};

export type FiscalYear = { year: number; report_month: number; budget_status: string; note: string };

const sum = (a: (number | null)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);

/** Same rules as the Excel tracker. */
export function statusOf(fyBudget: number, ytdPlan: number, ytdActual: number): Status {
  if (fyBudget === 0) return ytdActual === 0 ? "–" : "No budget";
  if (ytdActual > fyBudget) return "Over budget";
  if (ytdActual > ytdPlan) return "Above plan";
  return "On track";
}

export function derive(budget: number[], actual: (number | null)[], rpt: number) {
  const fyBudget = sum(budget);
  const ytdPlan = sum(budget.slice(0, rpt));
  const ytdActual = sum(actual.slice(0, rpt));
  return {
    fyBudget,
    ytdPlan,
    ytdActual,
    fyActual: sum(actual),
    balance: fyBudget - ytdActual,
    util: fyBudget ? ytdActual / fyBudget : null,
    status: statusOf(fyBudget, ytdPlan, ytdActual),
  };
}

export async function getFiscalYear(year: number): Promise<FiscalYear | null> {
  const r = await q<FiscalYear>(`SELECT year, report_month, budget_status, note FROM fiscal_years WHERE year=$1`, [year]);
  return r[0] ?? null;
}

/** Report month: the saved setting, else the last month that has any actual keyed in. */
export async function reportMonthFor(year: number): Promise<number> {
  const fy = await getFiscalYear(year);
  if (fy) return fy.report_month;
  const r = await q<{ m: number | null }>(`SELECT MAX(month) AS m FROM monthly WHERE year=$1 AND actual IS NOT NULL`, [year]);
  return r[0]?.m ?? 12;
}

export async function listYears(): Promise<number[]> {
  const rows = await q<{ y: number }>(`SELECT DISTINCT year AS y FROM monthly UNION SELECT year FROM fiscal_years`);
  const s = new Set(rows.map((r) => r.y));
  s.add(currentYear());
  return [...s].sort((a, b) => b - a);
}

export async function getLines(year: number, rpt: number, opts: { includeInactive?: boolean } = {}): Promise<LineRow[]> {
  const base = await q<Omit<LineRow, "budget" | "actual" | "remarks" | "workTotal" | "workCount" | "fyBudget" | "ytdPlan" | "ytdActual" | "fyActual" | "balance" | "util" | "status">>(
    `SELECT id, code, name, section, engineer, capex::float8 AS capex, sort, active FROM lines
      ${opts.includeInactive ? "" : "WHERE active OR EXISTS (SELECT 1 FROM monthly m WHERE m.line_id = lines.id AND m.year = $1)"}
      ORDER BY CASE section WHEN 'ride' THEN 0 ELSE 1 END, sort, code`,
    opts.includeInactive ? [] : [year],
  );
  const [monthly, remarks, work] = await Promise.all([
    q<{ line_id: number; month: number; budget: number; actual: number | null }>(
      `SELECT line_id, month, budget::float8 AS budget, actual::float8 AS actual FROM monthly WHERE year=$1`,
      [year],
    ),
    q<{ line_id: number; remarks: string }>(`SELECT line_id, remarks FROM line_remarks WHERE year=$1`, [year]),
    q<{ line_id: number; total: number; n: number }>(
      `SELECT line_id, COALESCE(SUM(budget),0)::float8 AS total, COUNT(*)::int AS n FROM work_items WHERE year=$1 GROUP BY line_id`,
      [year],
    ),
  ]);
  const mb = new Map<number, { b: number[]; a: (number | null)[] }>();
  for (const m of monthly) {
    if (!mb.has(m.line_id)) mb.set(m.line_id, { b: Array(12).fill(0), a: Array(12).fill(null) });
    const e = mb.get(m.line_id)!;
    e.b[m.month - 1] = m.budget;
    e.a[m.month - 1] = m.actual;
  }
  const rm = new Map(remarks.map((r) => [r.line_id, r.remarks]));
  const wk = new Map(work.map((w) => [w.line_id, w]));
  return base
    .filter((l) => opts.includeInactive || l.active || mb.has(l.id))
    .map((l) => {
      const e = mb.get(l.id) ?? { b: Array(12).fill(0), a: Array(12).fill(null) };
      return {
        ...l,
        budget: e.b,
        actual: e.a,
        remarks: rm.get(l.id) ?? "",
        workTotal: wk.get(l.id)?.total ?? 0,
        workCount: wk.get(l.id)?.n ?? 0,
        ...derive(e.b, e.a, rpt),
      };
    });
}

export function totals(lines: LineRow[], rpt: number) {
  const budget = Array(12).fill(0);
  const actual = Array(12).fill(0);
  let any = Array(12).fill(false);
  for (const l of lines)
    for (let m = 0; m < 12; m++) {
      budget[m] += l.budget[m];
      actual[m] += l.actual[m] ?? 0;
      if (l.actual[m] !== null) any[m] = true;
    }
  any = any.map(Boolean);
  return { budget, actual, hasActual: any as boolean[], ...derive(budget, actual, rpt) };
}

export async function getLineByCode(code: string) {
  const r = await q<{ id: number; code: string; name: string; section: "ride" | "r494"; engineer: string; capex: number | null; active: boolean }>(
    `SELECT id, code, name, section, engineer, capex::float8 AS capex, active FROM lines WHERE upper(code)=upper($1)`,
    [code],
  );
  return r[0] ?? null;
}

export type WorkItem = {
  id: number;
  seq: number;
  description: string;
  type: string;
  qty: string;
  planned_month: string;
  gl: string;
  budget: number | null;
  budget_text: string;
  justification: string;
};

export async function getWorkItems(lineId: number, year: number) {
  return q<WorkItem>(
    `SELECT id, seq, description, type, qty, planned_month, gl, budget::float8 AS budget, budget_text, justification
       FROM work_items WHERE line_id=$1 AND year=$2 ORDER BY seq, id`,
    [lineId, year],
  );
}

export async function getCommentary(lineId: number, year: number): Promise<string[]> {
  const rows = await q<{ month: number; text: string }>(`SELECT month, text FROM commentary WHERE line_id=$1 AND year=$2`, [lineId, year]);
  const out = Array(12).fill("");
  rows.forEach((r) => (out[r.month - 1] = r.text));
  return out;
}

export const REVENUE_METRICS: [string, string][] = [
  ["overall_pp", "Overall PP"],
  ["overall_actual", "Overall Actual"],
  ["gswra_pp", "GSW R&A PP"],
  ["gswra_actual", "GSW R&A Actual"],
];

export async function getRevenue(year: number) {
  const rows = await q<{ month: number; metric: string; amount: number | null }>(
    `SELECT month, metric, amount::float8 AS amount FROM revenue WHERE year=$1`,
    [year],
  );
  const out: Record<string, (number | null)[]> = {};
  for (const [k] of REVENUE_METRICS) out[k] = Array(12).fill(null);
  rows.forEach((r) => {
    if (out[r.metric]) out[r.metric][r.month - 1] = r.amount;
  });
  return out;
}

export async function getCostCentres(year: number) {
  const ccs = await q<{ code: string; name: string; sort: number; linked494: boolean }>(
    `SELECT code, name, sort, linked494 FROM cost_centres ORDER BY sort, code`,
  );
  const vals = await q<{ cc_code: string; month: number; amount: number | null }>(
    `SELECT cc_code, month, amount::float8 AS amount FROM cc_actuals WHERE year=$1`,
    [year],
  );
  return ccs.map((c) => {
    const v: (number | null)[] = Array(12).fill(null);
    vals.filter((x) => x.cc_code === c.code).forEach((x) => (v[x.month - 1] = x.amount));
    return { ...c, values: v };
  });
}
