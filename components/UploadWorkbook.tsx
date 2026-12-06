"use client";

import { useActionState, useState } from "react";
import { importWorkbook } from "@/app/actions";
import { parseWorkbook, fromExcelJS, MONTH_NAMES, type ParsedWorkbook } from "@/lib/workbook";
import { n0 } from "@/lib/format";

export default function UploadWorkbook() {
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, action, pending] = useActionState(importWorkbook, undefined);

  async function onFile(f: File | undefined) {
    setErr("");
    setParsed(null);
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) return setErr("Choose an .xlsx file (Excel workbook).");
    setBusy(true);
    try {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(await f.arrayBuffer());
      const dash = wb.getWorksheet("Dashboard");
      const rides = wb.getWorksheet("Rides");
      if (!dash || !rides) throw new Error(`This workbook needs sheets named “Dashboard” and “Rides”. Found: ${wb.worksheets.map((w) => w.name).join(", ")}`);
      setParsed(parseWorkbook(fromExcelJS(dash), fromExcelJS(rides)));
    } catch (e) {
      setErr((e as Error).message || "Couldn't read that file.");
    } finally {
      setBusy(false);
    }
  }

  const p = parsed;
  const rides = p?.lines.filter((l) => l.section === "ride") ?? [];
  const r494 = p?.lines.filter((l) => l.section === "r494") ?? [];
  const bad = p?.checks.filter((c) => !c.ok) ?? [];
  const sum = (a: (number | null)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);

  return (
    <div className="stack">
      <div className="card">
        <label className="f">Workbook (.xlsx)
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
        {busy && <p className="muted" style={{ marginTop: 10 }}>Reading workbook…</p>}
        {err && <div className="alert err" style={{ marginTop: 12 }}>{err}</div>}
      </div>

      {p && (
        <div className="card">
          <h2>Found in the workbook</h2>
          <dl className="kv" style={{ marginBottom: 14 }}>
            <dt>Financial year</dt><dd><b>{p.year}</b></dd>
            <dt>Reporting month</dt><dd>{MONTH_NAMES[p.reportMonth - 1]}</dd>
            <dt>Rides</dt><dd>{rides.length} · budget RM {n0(rides.reduce((s, l) => s + sum(l.budget), 0))} · actual RM {n0(rides.reduce((s, l) => s + sum(l.actual), 0))}</dd>
            <dt>R&amp;M 494 lines</dt><dd>{r494.length} · actual RM {n0(r494.reduce((s, l) => s + sum(l.actual), 0))}</dd>
            <dt>Work-scope lines</dt><dd>{p.lines.reduce((s, l) => s + l.workItems.length, 0)}</dd>
            <dt>Commentary entries</dt><dd>{p.lines.reduce((s, l) => s + l.commentary.length, 0)}</dd>
            <dt>Revenue rows</dt><dd>{p.revenue.length} · cost centres {p.costCentres.length}</dd>
          </dl>

          <div className="section-title">Checks against Excel&apos;s own totals</div>
          <table className="dense" style={{ marginBottom: 12 }}>
            <thead><tr><th>Check</th><th className="num">Excel</th><th className="num">Read</th><th></th></tr></thead>
            <tbody>
              {p.checks.map((c, i) => (
                <tr key={i}><td>{c.label}</td><td className="num">{n0(c.excel)}</td><td className="num">{n0(c.parsed)}</td><td>{c.ok ? <span className="badge b-good">✓ match</span> : <span className="badge b-bad">✗ differs</span>}</td></tr>
              ))}
            </tbody>
          </table>
          {p.warnings.length > 0 && (
            <div className="alert info"><b>Notes</b><ul>{p.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
          )}
          {bad.length > 0 && <div className="alert err">Some totals don&apos;t match. Open the file in Excel, let it recalculate and save, then try again. Or import anyway and check those rides.</div>}

          <form action={action}>
            <input type="hidden" name="json" value={JSON.stringify(p)} />
            {state?.error && <div className="alert err">{state.error}</div>}
            <div className="row">
              <button className="primary" type="submit" disabled={pending}>{pending ? "Importing…" : `Import ${p.year} (replaces ${p.year} in the system)`}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
