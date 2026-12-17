"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, tx } from "@/lib/db";
import { checkPassword, endSession, passwordConfigured, requireAuth, startSession } from "@/lib/auth";
import { parseAmount } from "@/lib/parse";
import { REVENUE_METRICS } from "@/lib/data";
import type { ParsedWorkbook } from "@/lib/workbook";
import { importParsed } from "@/lib/importer";

export type FormState = { error?: string; ok?: string; details?: string[] } | undefined;

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);
const MAX_ABS = 1e13;

/** "" → null; otherwise a number, or throws with a readable message. */
function money(raw: string, label: string): number | null {
  if (raw.trim() === "" || raw.trim() === "-") return null;
  const n = parseAmount(raw);
  if (n === null || Math.abs(n) > MAX_ABS) throw new Error(`${label}: “${raw}” is not a number.`);
  return n;
}

const done = (msg: string): FormState => {
  revalidatePath("/", "layout");
  return { ok: msg };
};

/* ---------- Login ---------- */

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  if (!passwordConfigured())
    return { error: "APP_PASSWORD is not set on the server. Add it in Vercel → Settings → Environment Variables, then redeploy." };
  if (!checkPassword(String(fd.get("password") ?? ""))) {
    await new Promise((r) => setTimeout(r, 600));
    return { error: "Wrong password." };
  }
  await startSession();
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/* ---------- Monthly actuals (the yellow key-in cells) ---------- */

export async function saveActuals(year: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const rpt = Number(fd.get("report_month"));
  const updates: [number, number, number | null][] = [];
  const remarks: [number, string][] = [];
  try {
    for (const [k, v] of fd.entries()) {
      let m = k.match(/^a_(\d+)_(\d{1,2})$/);
      if (m) {
        const month = Number(m[2]);
        if (month < 1 || month > 12) continue;
        updates.push([Number(m[1]), month, money(String(v), String(fd.get(`label_${m[1]}`) ?? "Value") + ` (month ${month})`)]);
        continue;
      }
      m = k.match(/^r_(\d+)$/);
      if (m) remarks.push([Number(m[1]), String(v).trim().slice(0, 1000)]);
    }
  } catch (e) {
    return { error: (e as Error).message };
  }
  await tx(async (run) => {
    if (rpt >= 1 && rpt <= 12)
      await run(
        `INSERT INTO fiscal_years (year, report_month) VALUES ($1,$2)
         ON CONFLICT (year) DO UPDATE SET report_month = EXCLUDED.report_month, updated_at = now()`,
        [year, rpt],
      );
    if (updates.length)
      await run(
        `INSERT INTO monthly (line_id, year, month, actual)
         SELECT x.line_id, $2, x.month, x.actual FROM json_to_recordset($1::json) AS x(line_id int, month int, actual numeric)
         ON CONFLICT (line_id, year, month) DO UPDATE SET actual = EXCLUDED.actual`,
        [JSON.stringify(updates.map(([line_id, month, actual]) => ({ line_id, month, actual }))), year],
      );
    if (remarks.length)
      await run(
        `INSERT INTO line_remarks (line_id, year, remarks)
         SELECT x.line_id, $2, x.remarks FROM json_to_recordset($1::json) AS x(line_id int, remarks text)
         ON CONFLICT (line_id, year) DO UPDATE SET remarks = EXCLUDED.remarks`,
        [JSON.stringify(remarks.map(([line_id, r]) => ({ line_id, remarks: r }))), year],
      );
  });
  return done(`Saved ${year} actuals.`);
}

/* ---------- Commentary ---------- */

export async function saveCommentary(lineId: number, year: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  await tx(async (run) => {
    await run(`DELETE FROM commentary WHERE line_id=$1 AND year=$2`, [lineId, year]);
    const rows = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, text: String(fd.get(`c${i + 1}`) ?? "").slice(0, 8000) })).filter(
      (r) => r.text.trim(),
    );
    await run(
      `INSERT INTO commentary (line_id, year, month, text)
       SELECT $2, $3, x.month, x.text FROM json_to_recordset($1::json) AS x(month int, text text)`,
      [JSON.stringify(rows), lineId, year],
    );
  });
  return done("Commentary saved.");
}

/* ---------- Budget: monthly phasing + work scope for one line ---------- */

type ItemIn = {
  description: string;
  type: string;
  qty: string;
  planned_month: string;
  gl: string;
  budget: string;
  justification: string;
};

export async function saveLineBudget(lineId: number, year: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  let months: number[];
  let items: ItemIn[];
  try {
    months = Array.from({ length: 12 }, (_, i) => money(str(fd, `b${i + 1}`, 40), `Month ${i + 1}`) ?? 0);
    items = JSON.parse(String(fd.get("items") ?? "[]"));
    if (!Array.isArray(items) || items.length > 300) throw new Error("Work scope list is invalid.");
    items.forEach((it, i) => {
      const b = String(it.budget ?? "").trim();
      if (b && b !== "-" && parseAmount(b) === null) throw new Error(`Work item ${i + 1}: budget “${b}” is not a number.`);
    });
  } catch (e) {
    return { error: (e as Error).message };
  }
  await tx(async (run) => {
    await run(
      `INSERT INTO monthly (line_id, year, month, budget)
       SELECT $1, $2, g.m, ($3::numeric[])[g.m] FROM generate_series(1,12) AS g(m)
       ON CONFLICT (line_id, year, month) DO UPDATE SET budget = EXCLUDED.budget`,
      [lineId, year, months],
    );
    await run(`DELETE FROM work_items WHERE line_id=$1 AND year=$2`, [lineId, year]);
    let seq = 0;
    for (const it of items) {
      const desc = String(it.description ?? "").trim().slice(0, 500);
      const raw = String(it.budget ?? "").trim();
      const b = raw && raw !== "-" ? parseAmount(raw) : null;
      if (!desc && b === null) continue;
      seq++;
      await run(
        `INSERT INTO work_items (line_id, year, seq, description, type, qty, planned_month, gl, budget, budget_text, justification)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          lineId,
          year,
          seq,
          desc,
          String(it.type ?? "").slice(0, 40),
          String(it.qty ?? "").slice(0, 40),
          String(it.planned_month ?? "").slice(0, 60),
          String(it.gl ?? "").slice(0, 20),
          b,
          b === null ? raw.slice(0, 20) : "",
          String(it.justification ?? "").slice(0, 4000),
        ],
      );
    }
    await run(`INSERT INTO fiscal_years (year) VALUES ($1) ON CONFLICT DO NOTHING`, [year]);
  });
  return done("Budget saved.");
}

/* ---------- New financial year ---------- */

export async function startYear(year: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const from = Number(fd.get("from"));
  const mode = String(fd.get("mode"));
  if (!from || from === year) return { error: "Choose the year to copy from." };
  const [{ n }] = await q<{ n: number }>(
    `SELECT (SELECT COUNT(*) FROM monthly WHERE year=$1 AND budget <> 0) + (SELECT COUNT(*) FROM work_items WHERE year=$1) AS n`,
    [year],
  );
  if (Number(n) > 0 && str(fd, "confirm", 20) !== "REPLACE")
    return { error: `${year} already has budget figures. Type REPLACE to overwrite them with a copy of ${from}.` };

  await tx(async (run) => {
    await run(`UPDATE monthly SET budget = 0 WHERE year=$1`, [year]);
    await run(`DELETE FROM work_items WHERE year=$1`, [year]);
    if (mode === "all" || mode === "scope") {
      await run(
        `INSERT INTO work_items (line_id, year, seq, description, type, qty, planned_month, gl, budget, budget_text, justification)
         SELECT w.line_id, $1, w.seq, w.description, w.type, w.qty, w.planned_month, w.gl,
                ${mode === "all" ? "w.budget" : "NULL"}, ${mode === "all" ? "w.budget_text" : "''"}, w.justification
           FROM work_items w JOIN lines l ON l.id = w.line_id WHERE w.year=$2 AND l.active`,
        [year, from],
      );
    }
    if (mode === "all") {
      await run(
        `INSERT INTO monthly (line_id, year, month, budget)
         SELECT m.line_id, $1, m.month, m.budget FROM monthly m JOIN lines l ON l.id = m.line_id WHERE m.year=$2 AND l.active
         ON CONFLICT (line_id, year, month) DO UPDATE SET budget = EXCLUDED.budget`,
        [year, from],
      );
    }
    await run(
      `INSERT INTO fiscal_years (year, report_month, budget_status, note) VALUES ($1, 1, 'draft', $2)
       ON CONFLICT (year) DO UPDATE SET budget_status='draft', note=EXCLUDED.note, updated_at=now()`,
      [year, `Started from ${from} (${mode === "all" ? "budgets + work scope copied" : mode === "scope" ? "work scope copied, amounts blank" : "blank"})`],
    );
  });
  revalidatePath("/", "layout");
  redirect(`/budget?year=${year}`);
}

export async function setBudgetStatus(year: number, status: "draft" | "approved") {
  await requireAuth();
  await q(
    `INSERT INTO fiscal_years (year, budget_status) VALUES ($1,$2)
     ON CONFLICT (year) DO UPDATE SET budget_status = EXCLUDED.budget_status, updated_at = now()`,
    [year, status],
  );
  revalidatePath("/", "layout");
}

/* ---------- Cost breakdown: revenue + other cost centres ---------- */

export async function saveBreakdown(year: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const rev: [string, number, number | null][] = [];
  const cc: [string, number, number | null][] = [];
  const metrics = new Set(REVENUE_METRICS.map(([k]) => k));
  try {
    for (const [k, v] of fd.entries()) {
      let m = k.match(/^rv_([a-z_]+)_(\d{1,2})$/);
      if (m && metrics.has(m[1])) rev.push([m[1], Number(m[2]), money(String(v), "Revenue")]);
      m = k.match(/^cc_([^_]+)_(\d{1,2})$/);
      if (m) cc.push([m[1], Number(m[2]), money(String(v), `Cost centre ${m[1]}`)]);
    }
  } catch (e) {
    return { error: (e as Error).message };
  }
  await tx(async (run) => {
    await run(
      `INSERT INTO revenue (year, month, metric, amount)
       SELECT $2, x.month, x.metric, x.amount FROM json_to_recordset($1::json) AS x(month int, metric text, amount numeric)
       ON CONFLICT (year, month, metric) DO UPDATE SET amount = EXCLUDED.amount`,
      [JSON.stringify(rev.map(([metric, month, amount]) => ({ metric, month, amount }))), year],
    );
    await run(
      `INSERT INTO cc_actuals (cc_code, year, month, amount)
       SELECT x.cc_code, $2, x.month, x.amount FROM json_to_recordset($1::json) AS x(cc_code text, month int, amount numeric)
        WHERE EXISTS (SELECT 1 FROM cost_centres c WHERE c.code = x.cc_code AND NOT c.linked494)
       ON CONFLICT (cc_code, year, month) DO UPDATE SET amount = EXCLUDED.amount`,
      [JSON.stringify(cc.map(([cc_code, month, amount]) => ({ cc_code, month, amount }))), year],
    );
  });
  return done("Saved.");
}

/* ---------- Rides / lines master ---------- */

export async function saveLine(id: number | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const code = str(fd, "code", 12).toUpperCase();
  const name = str(fd, "name", 120);
  const section = str(fd, "section", 10) === "r494" ? "r494" : "ride";
  if (!/^[A-Z0-9][A-Z0-9-]{0,11}$/.test(code)) return { error: "Code: letters, digits and dashes only (e.g. TTC)." };
  if (!name) return { error: "Enter a name." };
  let capex: number | null;
  try {
    capex = money(str(fd, "capex", 30), "CapEx");
  } catch (e) {
    return { error: (e as Error).message };
  }
  const vals = [code, name, section, str(fd, "engineer", 120), capex, Number(fd.get("sort")) || 0, fd.get("active") === "on"];
  try {
    if (id) await q(`UPDATE lines SET code=$1, name=$2, section=$3, engineer=$4, capex=$5, sort=$6, active=$7 WHERE id=$8`, [...vals, id]);
    else await q(`INSERT INTO lines (code, name, section, engineer, capex, sort, active) VALUES ($1,$2,$3,$4,$5,$6,$7)`, vals);
  } catch {
    return { error: `Code ${code} is already used.` };
  }
  return done(id ? `Saved ${code}.` : `Added ${code}.`);
}

/* ---------- Workbook upload ---------- */

export async function importWorkbook(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  let p: ParsedWorkbook;
  try {
    p = JSON.parse(String(fd.get("json") ?? ""));
    if (!p || !Number.isInteger(p.year) || !Array.isArray(p.lines) || p.lines.length === 0 || p.lines.length > 500) throw new Error();
  } catch {
    return { error: "The workbook data didn't come through. Choose the file again." };
  }
  const year = p.year;
  await tx((run) => importParsed(p, run));
  revalidatePath("/", "layout");
  redirect(`/?year=${year}&imported=1`);
}

/* ---------- Danger zone ---------- */

export async function deleteYear(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const year = Number(fd.get("year"));
  if (!year || str(fd, "confirm", 20) !== `DELETE ${year}`) return { error: `Type DELETE ${year || "<year>"} to confirm.` };
  await tx(async (run) => {
    for (const t of ["monthly", "work_items", "commentary", "line_remarks", "revenue", "cc_actuals", "fiscal_years"])
      await run(`DELETE FROM ${t} WHERE year=$1`, [year]);
  });
  return done(`All ${year} data deleted.`);
}

/** Saves one month's commentary (used by the view/edit panel on the ride page). Empty text deletes it. */
export async function saveCommentMonth(lineId: number, year: number, month: number, text: string): Promise<FormState> {
  await requireAuth();
  if (!Number.isInteger(lineId) || !Number.isInteger(year) || month < 1 || month > 12) return { error: "Invalid month." };
  const t = String(text ?? "").slice(0, 8000);
  if (t.trim())
    await q(
      `INSERT INTO commentary (line_id, year, month, text) VALUES ($1,$2,$3,$4)
       ON CONFLICT (line_id, year, month) DO UPDATE SET text = EXCLUDED.text`,
      [lineId, year, month, t],
    );
  else await q(`DELETE FROM commentary WHERE line_id=$1 AND year=$2 AND month=$3`, [lineId, year, month]);
  revalidatePath(`/rides`, "layout");
  return { ok: "Saved." };
}

/** Saves the engineer's explanation of one line's variance for a reporting month. */
export async function saveVarianceNote(
  lineId: number,
  year: number,
  month: number,
  note: { reason: string; explanation: string; expected: string; impact: string; impact_note: string },
): Promise<FormState & { updated_at?: string }> {
  await requireAuth();
  if (!Number.isInteger(lineId) || !Number.isInteger(year) || month < 1 || month > 12) return { error: "Invalid ride or month." };
  const v = (x: unknown, n: number) => String(x ?? "").slice(0, n);
  const empty = !note.reason && !note.explanation.trim() && !note.expected.trim() && !note.impact && !note.impact_note.trim();
  if (empty) {
    await q(`DELETE FROM variance_notes WHERE line_id=$1 AND year=$2 AND month=$3`, [lineId, year, month]);
    revalidatePath("/analysis");
    return { ok: "Cleared." };
  }
  const r = await q<{ updated_at: string }>(
    `INSERT INTO variance_notes (line_id, year, month, reason, explanation, expected, impact, impact_note, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())
     ON CONFLICT (line_id, year, month) DO UPDATE SET reason=EXCLUDED.reason, explanation=EXCLUDED.explanation,
       expected=EXCLUDED.expected, impact=EXCLUDED.impact, impact_note=EXCLUDED.impact_note, updated_at=now()
     RETURNING to_char(updated_at AT TIME ZONE 'Asia/Kuala_Lumpur','DD Mon YYYY HH24:MI') AS updated_at`,
    [lineId, year, month, v(note.reason, 60), v(note.explanation, 6000), v(note.expected, 80), v(note.impact, 60), v(note.impact_note, 2000)],
  );
  revalidatePath("/analysis");
  return { ok: "Saved.", updated_at: r[0]?.updated_at };
}

/* ---------- Purchase requests per ride ---------- */

type PRIn = { pr_number: string; title: string; status: string; po_number: string };

export async function savePR(
  lineId: number,
  year: number,
  id: number | null,
  pr: PRIn,
): Promise<FormState & { item?: { id: number } & PRIn }> {
  await requireAuth();
  const { PR_STATUSES } = await import("@/lib/constants");
  const v = (x: unknown, n: number) => String(x ?? "").trim().slice(0, n);
  const item = {
    pr_number: v(pr.pr_number, 40),
    title: v(pr.title, 300),
    status: (PR_STATUSES as readonly string[]).includes(pr.status) ? pr.status : "Pending",
    po_number: v(pr.po_number, 40),
  };
  if (!item.pr_number && !item.title) return { error: "Enter a PR number or a title." };
  const rows = id
    ? await q<{ id: number }>(
        `UPDATE pr_items SET pr_number=$1, title=$2, status=$3, po_number=$4, updated_at=now() WHERE id=$5 AND line_id=$6 RETURNING id`,
        [item.pr_number, item.title, item.status, item.po_number, id, lineId],
      )
    : await q<{ id: number }>(
        `INSERT INTO pr_items (line_id, year, pr_number, title, status, po_number) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [lineId, year, item.pr_number, item.title, item.status, item.po_number],
      );
  if (!rows.length) return { error: "That PR no longer exists. Refresh the page." };
  revalidatePath("/rides", "layout");
  return { ok: "Saved.", item: { id: rows[0].id, ...item } };
}

export async function deletePR(lineId: number, id: number): Promise<FormState> {
  await requireAuth();
  await q(`DELETE FROM pr_items WHERE id=$1 AND line_id=$2`, [id, lineId]);
  revalidatePath("/rides", "layout");
  return { ok: "Deleted." };
}

/* ---------- Purchase request form line items ---------- */

type PRLineIn = { material_no: string; description: string; qty: string; uom: string; stock_bal: string; unit_cost: string; pr_number: string; remark: string };

export async function savePRLine(
  lineId: number,
  year: number,
  id: number | null,
  f: PRLineIn,
): Promise<FormState & { item?: { id: number; qty: number | null; unit_cost: number | null } }> {
  await requireAuth();
  const v = (x: unknown, n: number) => String(x ?? "").trim().slice(0, n);
  const num = (x: string, label: string) => {
    const t = String(x ?? "").trim();
    if (!t || t === "-") return null;
    const n = parseAmount(t);
    if (n === null || n < 0 || n > 1e12) throw new Error(`${label}: “${t}” is not a number.`);
    return n;
  };
  let qty: number | null, unit: number | null;
  try {
    qty = num(f.qty, "Qty");
    unit = num(f.unit_cost, "Estimated cost / unit");
  } catch (e) {
    return { error: (e as Error).message };
  }
  const desc = v(f.description, 500);
  if (!desc && !v(f.material_no, 40)) return { error: "Enter a material number or a description." };
  const vals = [v(f.material_no, 40), desc, qty, v(f.uom, 20), v(f.stock_bal, 20), unit, v(f.pr_number, 40).toUpperCase(), v(f.remark, 2000)];
  const rows = id
    ? await q<{ id: number }>(
        `UPDATE pr_lines SET material_no=$1, description=$2, qty=$3, uom=$4, stock_bal=$5, unit_cost=$6, pr_number=$7, remark=$8, updated_at=now()
          WHERE id=$9 AND line_id=$10 RETURNING id`,
        [...vals, id, lineId],
      )
    : await q<{ id: number }>(
        `INSERT INTO pr_lines (line_id, year, material_no, description, qty, uom, stock_bal, unit_cost, pr_number, remark)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [lineId, year, ...vals],
      );
  if (!rows.length) return { error: "That item no longer exists. Refresh the page." };
  revalidatePath("/pr");
  return { ok: "Saved.", item: { id: rows[0].id, qty, unit_cost: unit } };
}

export async function deletePRLine(lineId: number, id: number): Promise<FormState> {
  await requireAuth();
  await q(`DELETE FROM pr_lines WHERE id=$1 AND line_id=$2`, [id, lineId]);
  revalidatePath("/pr");
  return { ok: "Deleted." };
}

/* ---------- Weekly tracking: support-needed items ---------- */

export async function saveWeeklyIssue(
  id: number | null,
  weekStartIso: string,
  f: { line_id: string; issue: string; support: string; owner: string; due: string; status: string },
): Promise<FormState & { id?: number; closed_week?: string | null }> {
  await requireAuth();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStartIso)) return { error: "Invalid week." };
  const v = (x: unknown, n: number) => String(x ?? "").trim().slice(0, n);
  const status = ["Open", "In progress", "Closed"].includes(f.status) ? f.status : "Open";
  const issue = v(f.issue, 1000);
  if (!issue) return { error: "Describe the issue." };
  const lineId = Number(f.line_id) || null;
  const closed = status === "Closed" ? weekStartIso : null;
  const rows = id
    ? await q<{ id: number; closed_week: string | null }>(
        `UPDATE weekly_issues SET line_id=$1, issue=$2, support=$3, owner=$4, due=$5, status=$6,
           closed_week = CASE WHEN $6 = 'Closed' THEN COALESCE(closed_week, $7::date) ELSE NULL END, updated_at=now()
         WHERE id=$8 RETURNING id, to_char(closed_week,'YYYY-MM-DD') AS closed_week`,
        [lineId, issue, v(f.support, 1000), v(f.owner, 120), v(f.due, 60), status, weekStartIso, id],
      )
    : await q<{ id: number; closed_week: string | null }>(
        `INSERT INTO weekly_issues (week_start, line_id, issue, support, owner, due, status, closed_week)
         VALUES ($1::date,$2,$3,$4,$5,$6,$7,$8::date) RETURNING id, to_char(closed_week,'YYYY-MM-DD') AS closed_week`,
        [weekStartIso, lineId, issue, v(f.support, 1000), v(f.owner, 120), v(f.due, 60), status, closed],
      );
  if (!rows.length) return { error: "That item no longer exists. Refresh the page." };
  revalidatePath("/actuals");
  return { ok: "Saved.", id: rows[0].id, closed_week: rows[0].closed_week };
}

export async function deleteWeeklyIssue(id: number): Promise<FormState> {
  await requireAuth();
  await q(`DELETE FROM weekly_issues WHERE id=$1`, [id]);
  revalidatePath("/actuals");
  return { ok: "Deleted." };
}
