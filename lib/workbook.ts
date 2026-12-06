/**
 * Reads the "GSW R&M Tracker" workbook layout (Dashboard + Rides sheets) into plain data.
 * Finds everything by its labels, not by fixed row numbers, so inserted rows don't break it.
 * Pure functions: runs in the browser (upload page) and in Node (tests).
 */

export type CellValue = string | number | boolean | null;
export type Cell = { v: CellValue; f?: string };
export interface SheetLike {
  name: string;
  maxRow: number;
  cell(row: number, col: number): Cell;
}

export type ParsedLine = {
  code: string;
  name: string;
  section: "ride" | "r494";
  sort: number;
  engineer: string;
  remarks: string;
  capex: number | null;
  budget: number[]; // 12 months
  actual: (number | null)[]; // 12 months, null = blank cell
  workItems: {
    seq: number;
    description: string;
    type: string;
    qty: string;
    plannedMonth: string;
    gl: string;
    budget: number | null;
    budgetText: string;
    justification: string;
  }[];
  commentary: { month: number; text: string }[];
  excelBudgetTotal: number | null; // Excel's own computed full-year budget (for checking)
  excelActualTotal: number | null;
};

export type ParsedWorkbook = {
  year: number;
  reportMonth: number;
  lines: ParsedLine[];
  revenue: { metric: string; values: (number | null)[] }[];
  costCentres: { code: string; name: string; linked494: boolean; values: (number | null)[]; sort: number }[];
  checks: { label: string; excel: number; parsed: number; ok: boolean }[];
  warnings: string[];
};

export const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COL = (letters: string) => letters.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

const num = (c: Cell): number | null => {
  if (typeof c.v === "number" && isFinite(c.v)) return c.v;
  if (typeof c.v === "string") {
    const s = c.v.replace(/[,\s]|RM/gi, "");
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  }
  return null;
};
const text = (c: Cell) => (c.v === null || c.v === undefined ? "" : String(c.v)).trim();
const round2 = (n: number) => Math.round(n * 100) / 100;

function findRow(s: SheetLike, col: number, pred: (t: string) => boolean, from = 1, to = s.maxRow) {
  for (let r = from; r <= to; r++) if (pred(text(s.cell(r, col)))) return r;
  return -1;
}

export function parseWorkbook(dash: SheetLike, rides: SheetLike): ParsedWorkbook {
  const warnings: string[] = [];
  const checks: ParsedWorkbook["checks"] = [];
  const B = 2, C = 3, D = 4, E = 5, K = 11, M = 13, Y = 25;

  // ---- Year & reporting month (Dashboard!D4 / F4, found by label) ----
  let year = 0;
  let reportMonth = 12;
  const fyRow = findRow(dash, B, (t) => /^financial year$/i.test(t), 1, 20);
  if (fyRow > 0) {
    year = num(dash.cell(fyRow, D)) ?? 0;
    for (let c = E; c <= 10; c++) {
      if (/reporting month/i.test(text(dash.cell(fyRow, c)))) {
        const m = MONTH_NAMES.indexOf(text(dash.cell(fyRow, c + 1)).slice(0, 3));
        if (m >= 0) reportMonth = m + 1;
      }
    }
  }
  if (!year) {
    warnings.push("Couldn't find 'Financial Year' on the Dashboard; assumed 2026.");
    year = 2026;
  }

  // ---- Dashboard tables: rides and R&M 494 ----
  const lines: ParsedLine[] = [];
  const byDashRow = new Map<number, ParsedLine>();
  const readTable = (headerRow: number, section: "ride" | "r494") => {
    for (let r = headerRow + 1; r <= dash.maxRow; r++) {
      const code = text(dash.cell(r, C));
      const label = text(dash.cell(r, B));
      if (!code || /total/i.test(label)) break;
      const actual: (number | null)[] = [];
      for (let m = 0; m < 12; m++) actual.push(num(dash.cell(r, M + m)));
      const line: ParsedLine = {
        code,
        name: text(dash.cell(r, D)),
        section,
        sort: lines.length + 1,
        engineer: "",
        remarks: text(dash.cell(r, K)),
        capex: null,
        budget: Array(12).fill(0),
        actual,
        workItems: [],
        commentary: [],
        excelBudgetTotal: num(dash.cell(r, E)),
        excelActualTotal: num(dash.cell(r, Y)),
      };
      lines.push(line);
      byDashRow.set(r, line);
    }
  };
  const ridesHeader = findRow(dash, D, (t) => t === "Ride");
  const r494Header = findRow(dash, D, (t) => /^R&M 494$/i.test(t));
  if (ridesHeader < 0) throw new Error("Couldn't find the Rides table on the Dashboard sheet (header 'Ride').");
  readTable(ridesHeader, "ride");
  if (r494Header > 0) readTable(r494Header, "r494");
  else warnings.push("No 'R&M 494' table found on the Dashboard.");

  const lineByCode = new Map(lines.map((l) => [l.code.toUpperCase(), l]));

  // ---- Rides sheet: one block per ride ----
  const blockStarts: { row: number; code: string; title: string }[] = [];
  for (let r = 1; r <= rides.maxRow; r++) {
    const m = text(rides.cell(r, B)).match(/^([A-Z0-9][A-Z0-9-]{1,11})\s+·\s+(.+)$/);
    if (m) blockStarts.push({ row: r, code: m[1], title: m[2] });
  }
  blockStarts.forEach((blk, i) => {
    const end = i + 1 < blockStarts.length ? blockStarts[i + 1].row - 1 : rides.maxRow;
    const line = lineByCode.get(blk.code.toUpperCase());
    if (!line) {
      warnings.push(`Rides sheet has a block for ${blk.code} but the Dashboard has no row for it; skipped.`);
      return;
    }
    const eng = text(rides.cell(blk.row + 1, B)).match(/engineer in charge:\s*(.*)$/i);
    if (eng) line.engineer = eng[1].trim();

    const budRow = findRow(rides, B, (t) => /^month budget$/i.test(t), blk.row, end);
    if (budRow > 0) for (let m = 0; m < 12; m++) line.budget[m] = num(rides.cell(budRow, D + m)) ?? 0;
    else warnings.push(`${blk.code}: no 'Month Budget' row found.`);

    const wsHeader = findRow(rides, C, (t) => /^description of work$/i.test(t), blk.row, end);
    if (wsHeader > 0) {
      for (let r = wsHeader + 1; r <= end; r++) {
        const desc = text(rides.cell(r, C));
        if (/^total work-scope budget/i.test(desc)) break;
        if (!desc && !text(rides.cell(r, B))) continue;
        const bcell = rides.cell(r, 8);
        line.workItems.push({
          seq: num(rides.cell(r, B)) ?? line.workItems.length + 1,
          description: desc,
          type: text(rides.cell(r, D)),
          qty: text(rides.cell(r, E)),
          plannedMonth: text(rides.cell(r, 6)),
          gl: text(rides.cell(r, 7)),
          budget: num(bcell),
          budgetText: num(bcell) === null ? text(bcell) : "",
          justification: text(rides.cell(r, 9)),
        });
      }
    }

    const comRow = findRow(rides, B, (t) => /^monthly commentary/i.test(t), blk.row, end);
    if (comRow > 0) {
      for (let r = comRow + 1; r <= Math.min(end, comRow + 14); r++) {
        const mi = MONTH_NAMES.indexOf(text(rides.cell(r, B)).slice(0, 3));
        const t = text(rides.cell(r, C));
        if (mi >= 0 && t) line.commentary.push({ month: mi + 1, text: t });
      }
    }
  });

  // ---- Engineer, CapEx (section F), revenue (A), cost centres (B) ----
  const capexHeader = findRow(dash, B, (t) => /R&M COST vs ACQUISITION COST/i.test(t));
  if (capexHeader > 0) {
    for (let r = capexHeader + 1; r <= dash.maxRow; r++) {
      const label = text(dash.cell(r, B));
      if (!label || /^total/i.test(label)) break;
      // Column F is "=G<row>", i.e. points at the ride's Dashboard row — more reliable than the label.
      const ref = (dash.cell(r, 6).f ?? "").match(/^=?\$?G\$?(\d+)$/);
      let line = ref ? byDashRow.get(Number(ref[1])) : undefined;
      if (!line) {
        const code = label.match(/^\(([A-Z0-9]+)\)/)?.[1];
        line = code ? lineByCode.get(code) : undefined;
      }
      if (line) line.capex = num(dash.cell(r, E));
      else warnings.push(`CapEx row “${label}” didn't match a ride; skipped.`);
    }
  }

  const revenue: ParsedWorkbook["revenue"] = [];
  const revMap: Record<string, string> = {
    "overall pp": "overall_pp",
    "overall actual": "overall_actual",
    "gsw r&a pp": "gswra_pp",
    "gsw r&a actual": "gswra_actual",
  };
  const revHeader = findRow(dash, B, (t) => /^A · REVENUE/i.test(t));
  if (revHeader > 0) {
    for (let r = revHeader + 1; r <= revHeader + 12; r++) {
      const key = revMap[text(dash.cell(r, B)).toLowerCase()];
      if (!key) continue;
      const values: (number | null)[] = [];
      for (let m = 0; m < 12; m++) values.push(num(dash.cell(r, M + m)));
      revenue.push({ metric: key, values });
    }
  }

  const costCentres: ParsedWorkbook["costCentres"] = [];
  const ccHeader = findRow(dash, B, (t) => /^B · R&M COST BY COST CENTRE/i.test(t));
  if (ccHeader > 0) {
    for (let r = ccHeader + 1; r <= dash.maxRow; r++) {
      const label = text(dash.cell(r, B));
      if (!label || /total\)?$/i.test(label) || /^GSW R&M EXPENSES/i.test(label)) break;
      const code = label.match(/\((\d{3})\)/)?.[1] ?? label;
      const linked = code === "494";
      const values: (number | null)[] = [];
      for (let m = 0; m < 12; m++) values.push(linked ? null : num(dash.cell(r, M + m)));
      costCentres.push({ code, name: label.replace(/\s*←.*$/, "").trim(), linked494: linked, values, sort: costCentres.length + 1 });
    }
  }

  // ---- Checks against Excel's own totals ----
  for (const l of lines) {
    const pb = round2(l.budget.reduce((a, b) => a + b, 0));
    const pa = round2(l.actual.reduce<number>((a, b) => a + (b ?? 0), 0));
    if (l.excelBudgetTotal !== null && Math.abs(pb - l.excelBudgetTotal) > 1)
      checks.push({ label: `${l.code} budget`, excel: l.excelBudgetTotal, parsed: pb, ok: false });
    if (l.excelActualTotal !== null && Math.abs(pa - l.excelActualTotal) > 1)
      checks.push({ label: `${l.code} actual`, excel: l.excelActualTotal, parsed: pa, ok: false });
  }
  const totRow = findRow(dash, B, (t) => /^TOTAL RIDES$/i.test(t));
  if (totRow > 0) {
    const rideLines = lines.filter((l) => l.section === "ride");
    const pb = round2(rideLines.reduce((s, l) => s + l.budget.reduce((a, b) => a + b, 0), 0));
    const pa = round2(rideLines.reduce((s, l) => s + l.actual.reduce<number>((a, b) => a + (b ?? 0), 0), 0));
    const eb = num(dash.cell(totRow, E));
    const ea = num(dash.cell(totRow, Y));
    if (eb !== null) checks.push({ label: "Total rides budget", excel: eb, parsed: pb, ok: Math.abs(eb - pb) <= 1 });
    if (ea !== null) checks.push({ label: "Total rides actual (full year)", excel: ea, parsed: pa, ok: Math.abs(ea - pa) <= 1 });
  }
  const subRow = findRow(dash, B, (t) => /^SUBTOTAL R&M 494$/i.test(t));
  if (subRow > 0) {
    const pa = round2(
      lines.filter((l) => l.section === "r494").reduce((s, l) => s + l.actual.reduce<number>((a, b) => a + (b ?? 0), 0), 0),
    );
    const ea = num(dash.cell(subRow, Y));
    if (ea !== null) checks.push({ label: "R&M 494 actual (full year)", excel: ea, parsed: pa, ok: Math.abs(ea - pa) <= 1 });
  }

  return { year, reportMonth, lines, revenue, costCentres, checks, warnings };
}

/* ---------- Adapter for ExcelJS worksheets ---------- */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromExcelJS(ws: any): SheetLike {
  const norm = (r: unknown): CellValue => {
    if (r === undefined || r === null) return null;
    if (typeof r === "number" || typeof r === "string" || typeof r === "boolean") return r;
    if (r instanceof Date) return r.toISOString().slice(0, 10);
    return null; // error values etc.
  };
  return {
    name: ws.name,
    maxRow: ws.rowCount,
    cell(row: number, col: number): Cell {
      const cell = ws.getRow(row).getCell(col);
      const v = cell.value;
      if (v === null || v === undefined) return { v: null };
      if (typeof v === "object" && !(v instanceof Date)) {
        if ("formula" in v || "sharedFormula" in v) {
          // cell.formula translates shared formulas to this cell's own references.
          return { v: norm(v.result), f: "=" + (cell.formula ?? v.formula ?? "") };
        }
        if ("richText" in v) return { v: v.richText.map((t: { text: string }) => t.text).join("") };
        if ("text" in v) return { v: String(v.text) };
        if ("error" in v) return { v: null };
      }
      return { v: norm(v) ?? String(v) };
    },
  };
}

export { COL };
