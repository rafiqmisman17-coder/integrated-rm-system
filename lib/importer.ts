import type { ParsedWorkbook } from "./workbook";
import { REVENUE_METRICS } from "./constants";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Run = <R = any>(text: string, params?: unknown[]) => Promise<R[]>;

const MAX_ABS = 1e13;

/** Writes one parsed workbook year into the database, replacing that year's data. Call inside a transaction. */
export async function importParsed(p: ParsedWorkbook, run: Run) {
  const year = p.year;
  const n = (v: unknown) => (typeof v === "number" && isFinite(v) && Math.abs(v) < MAX_ABS ? v : null);
  const s = (v: unknown, max: number) => String(v ?? "").slice(0, max);
    const ids = new Map<string, number>();
    const lineRows = p.lines.map((l) => ({
      code: s(l.code, 12).toUpperCase(),
      name: s(l.name, 120),
      section: l.section === "r494" ? "r494" : "ride",
      engineer: s(l.engineer, 120),
      capex: n(l.capex),
      sort: n(l.sort) ?? 0,
    }));
    const up = await run<{ id: number; code: string }>(
      `INSERT INTO lines (code, name, section, engineer, capex, sort)
       SELECT x.code, x.name, x.section, x.engineer, x.capex, x.sort
         FROM json_to_recordset($1::json) AS x(code text, name text, section text, engineer text, capex numeric, sort int)
       ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name, section=EXCLUDED.section, sort=EXCLUDED.sort,
         engineer = CASE WHEN EXCLUDED.engineer <> '' THEN EXCLUDED.engineer ELSE lines.engineer END,
         capex = COALESCE(EXCLUDED.capex, lines.capex)
       RETURNING id, code`,
      [JSON.stringify(lineRows)],
    );
    up.forEach((r) => ids.set(r.code, r.id));
    const idList = [...ids.values()];
    for (const t of ["monthly", "work_items", "commentary", "line_remarks"])
      await run(`DELETE FROM ${t} WHERE year=$1 AND line_id = ANY($2)`, [year, idList]);

    const monthly: object[] = [];
    const remarks: object[] = [];
    const items: object[] = [];
    const comments: object[] = [];
    for (const l of p.lines) {
      const id = ids.get(s(l.code, 12).toUpperCase())!;
      for (let m = 0; m < 12; m++) monthly.push({ line_id: id, month: m + 1, budget: n(l.budget?.[m]) ?? 0, actual: n(l.actual?.[m]) });
      if (l.remarks) remarks.push({ line_id: id, remarks: s(l.remarks, 1000) });
      (l.workItems ?? []).forEach((w, i) =>
        items.push({
          line_id: id, seq: i + 1, description: s(w.description, 500), type: s(w.type, 40), qty: s(w.qty, 40),
          planned_month: s(w.plannedMonth, 60), gl: s(w.gl, 20), budget: n(w.budget), budget_text: s(w.budgetText, 20),
          justification: s(w.justification, 4000),
        }),
      );
      const seen = new Set<number>();
      for (const c of l.commentary ?? [])
        if (c.month >= 1 && c.month <= 12 && !seen.has(c.month)) {
          seen.add(c.month);
          comments.push({ line_id: id, month: c.month, text: s(c.text, 8000) });
        }
    }
    await run(
      `INSERT INTO monthly (line_id, year, month, budget, actual)
       SELECT x.line_id, $2, x.month, x.budget, x.actual FROM json_to_recordset($1::json) AS x(line_id int, month int, budget numeric, actual numeric)`,
      [JSON.stringify(monthly), year],
    );
    await run(
      `INSERT INTO line_remarks (line_id, year, remarks)
       SELECT x.line_id, $2, x.remarks FROM json_to_recordset($1::json) AS x(line_id int, remarks text)`,
      [JSON.stringify(remarks), year],
    );
    await run(
      `INSERT INTO work_items (line_id, year, seq, description, type, qty, planned_month, gl, budget, budget_text, justification)
       SELECT x.line_id, $2, x.seq, x.description, x.type, x.qty, x.planned_month, x.gl, x.budget, x.budget_text, x.justification
         FROM json_to_recordset($1::json) AS x(line_id int, seq int, description text, type text, qty text, planned_month text,
              gl text, budget numeric, budget_text text, justification text)`,
      [JSON.stringify(items), year],
    );
    await run(
      `INSERT INTO commentary (line_id, year, month, text)
       SELECT x.line_id, $2, x.month, x.text FROM json_to_recordset($1::json) AS x(line_id int, month int, text text)`,
      [JSON.stringify(comments), year],
    );

    const rev: object[] = [];
    for (const r of p.revenue ?? []) {
      if (!REVENUE_METRICS.some(([k]) => k === r.metric)) continue;
      for (let m = 0; m < 12; m++) rev.push({ month: m + 1, metric: r.metric, amount: n(r.values?.[m]) });
    }
    await run(
      `INSERT INTO revenue (year, month, metric, amount)
       SELECT $2, x.month, x.metric, x.amount FROM json_to_recordset($1::json) AS x(month int, metric text, amount numeric)
       ON CONFLICT (year, month, metric) DO UPDATE SET amount = EXCLUDED.amount`,
      [JSON.stringify(rev), year],
    );
    const ccRows: object[] = [];
    for (const c of p.costCentres ?? []) {
      const code = s(c.code, 20);
      await run(
        `INSERT INTO cost_centres (code, name, sort, linked494) VALUES ($1,$2,$3,$4)
         ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name, sort=EXCLUDED.sort, linked494=EXCLUDED.linked494`,
        [code, s(c.name, 120), n(c.sort) ?? 0, !!c.linked494],
      );
      if (!c.linked494) for (let m = 0; m < 12; m++) ccRows.push({ cc_code: code, month: m + 1, amount: n(c.values?.[m]) });
    }
    await run(
      `INSERT INTO cc_actuals (cc_code, year, month, amount)
       SELECT x.cc_code, $2, x.month, x.amount FROM json_to_recordset($1::json) AS x(cc_code text, month int, amount numeric)
       ON CONFLICT (cc_code, year, month) DO UPDATE SET amount = EXCLUDED.amount`,
      [JSON.stringify(ccRows), year],
    );
    const rpt = n(p.reportMonth) ?? 12;
    await run(
      `INSERT INTO fiscal_years (year, report_month, budget_status, note) VALUES ($1,$2,'approved','Imported from Excel')
       ON CONFLICT (year) DO UPDATE SET report_month=EXCLUDED.report_month, budget_status='approved', note=EXCLUDED.note, updated_at=now()`,
      [year, Math.min(12, Math.max(1, rpt))],
    );
}
