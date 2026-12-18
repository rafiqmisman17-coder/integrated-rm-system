import { q } from "./db";
import { currentYear } from "./format";
import { REVENUE_METRICS } from "./constants";
import { derive, statusOf, type Status } from "./calc";
export { derive, statusOf, type Status };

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

export { REVENUE_METRICS };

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

export type VarianceNote = { line_id: number; month: number; reason: string; explanation: string; expected: string; impact: string; impact_note: string; updated_at: string };

/** Everything the variance analysis page needs for one year (plus last year's actuals for the LY comparison). */
export async function getAnalysisData(year: number) {
  const [lines, ly, items, comments, notes, lyRows] = await Promise.all([
    q<{ id: number; code: string; name: string; section: "ride" | "r494"; engineer: string; active: boolean }>(
      `SELECT id, code, name, section, engineer, active FROM lines ORDER BY CASE section WHEN 'ride' THEN 0 ELSE 1 END, sort, code`,
    ),
    q<{ line_id: number; month: number; actual: number | null }>(`SELECT line_id, month, actual::float8 AS actual FROM monthly WHERE year=$1`, [year - 1]),
    q<{ line_id: number; description: string; type: string; planned_month: string; budget: number | null }>(
      `SELECT line_id, description, type, planned_month, budget::float8 AS budget FROM work_items WHERE year=$1 ORDER BY line_id, seq`,
      [year],
    ),
    q<{ line_id: number; month: number; text: string }>(`SELECT line_id, month, text FROM commentary WHERE year=$1`, [year]),
    q<VarianceNote>(
      `SELECT line_id, month, reason, explanation, expected, impact, impact_note, to_char(updated_at AT TIME ZONE 'Asia/Kuala_Lumpur','DD Mon YYYY HH24:MI') AS updated_at
         FROM variance_notes WHERE year=$1`,
      [year],
    ),
    q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM monthly WHERE year=$1 AND actual IS NOT NULL`, [year - 1]),
  ]);
  const monthly = await q<{ line_id: number; month: number; budget: number; actual: number | null }>(
    `SELECT line_id, month, budget::float8 AS budget, actual::float8 AS actual FROM monthly WHERE year=$1`,
    [year],
  );
  const byLine = new Map<number, { budget: number[]; actual: (number | null)[]; ly: (number | null)[] }>();
  const get = (id: number) => {
    if (!byLine.has(id)) byLine.set(id, { budget: Array(12).fill(0), actual: Array(12).fill(null), ly: Array(12).fill(null) });
    return byLine.get(id)!;
  };
  monthly.forEach((m) => {
    const e = get(m.line_id);
    e.budget[m.month - 1] = m.budget;
    e.actual[m.month - 1] = m.actual;
  });
  ly.forEach((m) => (get(m.line_id).ly[m.month - 1] = m.actual));
  return {
    hasLY: (lyRows[0]?.n ?? 0) > 0,
    lines: lines
      .filter((l) => l.active || byLine.has(l.id))
      .map((l) => ({ ...l, ...(byLine.get(l.id) ?? { budget: Array(12).fill(0), actual: Array(12).fill(null), ly: Array(12).fill(null) }) })),
    items,
    comments,
    notes,
  };
}

export type PRItem = { id: number; pr_number: string; title: string; status: string; po_number: string };

export async function getPRs(lineId: number, year: number) {
  return q<PRItem>(`SELECT id, pr_number, title, status, po_number FROM pr_items WHERE line_id=$1 AND year=$2 ORDER BY created_at, id`, [lineId, year]);
}

export type PRLine = {
  id: number;
  line_id: number;
  code: string;
  material_no: string;
  description: string;
  qty: number | null;
  uom: string;
  stock_bal: string;
  unit_cost: number | null;
  pr_number: string;
  remark: string;
};

/** PR form line items for a year, for one ride (lineId) or all rides. */
export async function getPRLines(year: number, lineId: number | null) {
  return q<PRLine>(
    `SELECT p.id, p.line_id, l.code, p.material_no, p.description, p.qty::float8 AS qty, p.uom, p.stock_bal,
            p.unit_cost::float8 AS unit_cost, p.pr_number, p.remark
       FROM pr_lines p JOIN lines l ON l.id = p.line_id
      WHERE p.year = $1 ${lineId ? "AND p.line_id = $2" : ""}
      ORDER BY ${lineId ? "" : "l.sort, l.code, "}p.created_at, p.id`,
    lineId ? [year, lineId] : [year],
  );
}

/** Status and PO from the ride's PR tracker, keyed by ride id + PR number. */
export async function getPRStatusMap(year: number) {
  const rows = await q<{ line_id: number; pr_number: string; status: string; po_number: string }>(
    `SELECT line_id, pr_number, status, po_number FROM pr_items WHERE year=$1 AND pr_number <> ''`,
    [year],
  );
  const m: Record<string, { status: string; po_number: string }> = {};
  rows.forEach((r) => (m[`${r.line_id}|${r.pr_number.trim().toUpperCase()}`] = { status: r.status, po_number: r.po_number }));
  return m;
}

export type WeeklyIssue = { id: number; week_start: string; line_id: number | null; code: string | null; issue: string; support: string; owner: string; due: string; status: string; closed_week: string | null };

/** Items raised this week, plus older items still open, plus items closed this week. */
export async function getWeeklyIssues(weekStart: string) {
  return q<WeeklyIssue>(
    `SELECT w.id, to_char(w.week_start,'YYYY-MM-DD') AS week_start, w.line_id, l.code, w.issue, w.support, w.owner, w.due, w.status,
            to_char(w.closed_week,'YYYY-MM-DD') AS closed_week
       FROM weekly_issues w LEFT JOIN lines l ON l.id = w.line_id
      WHERE w.week_start <= $1::date AND (w.status <> 'Closed' OR w.closed_week >= $1::date)
      ORDER BY CASE w.status WHEN 'Closed' THEN 1 ELSE 0 END, w.week_start, w.id`,
    [weekStart],
  );
}

export type SpareItem = { line_id: number; code: string; name: string; engineer: string; type: string; qty: string; planned_month: string; gl: string; budget: number | null; budget_text: string; justification: string };

/** "General M&E Spare Parts" work-scope rows across all rides for a year (read only). */
export async function getGeneralSpares(year: number) {
  return q<SpareItem>(
    `SELECT l.id AS line_id, l.code, l.name, l.engineer, w.type, w.qty, w.planned_month, w.gl,
            w.budget::float8 AS budget, w.budget_text, w.justification
       FROM work_items w JOIN lines l ON l.id = w.line_id
      WHERE w.year = $1 AND lower(regexp_replace(w.description, '\\s+', ' ', 'g')) LIKE 'general m&e spare part%'
      ORDER BY l.sort, w.seq, w.id`,
    [year],
  );
}
