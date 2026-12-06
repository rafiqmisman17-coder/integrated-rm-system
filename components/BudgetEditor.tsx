"use client";

import { useMemo, useState } from "react";
import { MONTHS } from "@/lib/constants";
import { n0 } from "@/lib/format";

type Item = { description: string; type: string; qty: string; planned_month: string; gl: string; budget: string; justification: string };

const toNum = (s: string) => {
  const v = Number(String(s).replace(/[,\sRM]/gi, ""));
  return isFinite(v) ? v : 0;
};
const fmt = (n: number) => (n ? String(Math.round(n * 100) / 100) : "");
const BLANK: Item = { description: "", type: "Preventive", qty: "1 lot", planned_month: "Jan-Dec", gl: "41200", budget: "", justification: "" };

export default function BudgetEditor({
  year,
  months: initMonths,
  items: initItems,
  prev,
}: {
  year: number;
  months: number[];
  items: Item[];
  prev: { budget: number[]; actual: (number | null)[] } | null;
}) {
  const [months, setMonths] = useState(initMonths.map(fmt));
  const [items, setItems] = useState<Item[]>(initItems.length ? initItems : []);
  const monthTotal = useMemo(() => months.reduce((s, v) => s + toNum(v), 0), [months]);
  const workTotal = useMemo(() => items.reduce((s, w) => s + toNum(w.budget), 0), [items]);
  const diff = workTotal - monthTotal;

  const setItem = (i: number, k: keyof Item, v: string) => setItems((a) => a.map((w, j) => (j === i ? { ...w, [k]: v } : w)));
  const spread = (total: number, pattern?: number[]) => {
    if (pattern && pattern.some((v) => v)) {
      const pt = pattern.reduce((a, b) => a + b, 0);
      const vals = pattern.map((v) => Math.round((total * v) / pt));
      vals[11] += Math.round(total) - vals.reduce((a, b) => a + b, 0);
      setMonths(vals.map(fmt));
    } else {
      const base = Math.floor(total / 12);
      const vals = Array(12).fill(base);
      vals[11] += Math.round(total) - base * 12;
      setMonths(vals.map(fmt));
    }
  };
  const prevFyActual = prev ? prev.actual.reduce<number>((s, v) => s + (v ?? 0), 0) : 0;
  const prevFyBudget = prev ? prev.budget.reduce((s, v) => s + v, 0) : 0;

  return (
    <div className="stack">
      <input type="hidden" name="items" value={JSON.stringify(items)} />

      <div className="card" style={{ padding: 0 }}>
        <div className="cardhead" style={{ padding: "16px 18px 0", flexWrap: "wrap" }}>
          <h2>Monthly phasing (RM)</h2>
          <div className="row" style={{ gap: 6 }}>
            <button type="button" onClick={() => spread(workTotal)} disabled={!workTotal}>Spread work-scope total evenly</button>
            {prev && prevFyBudget > 0 && (
              <button type="button" onClick={() => spread(workTotal || monthTotal, prev.budget)}>Use {year - 1} phasing</button>
            )}
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="dense keyin">
            <thead><tr><th className="sticky"></th>{MONTHS.map((m) => <th key={m} className="num">{m}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>
              <tr>
                <td className="sticky"><b>{year} budget</b></td>
                {MONTHS.map((m, i) => (
                  <td key={m}>
                    <input className="grid-input" type="text" inputMode="decimal" name={`b${i + 1}`} value={months[i]}
                      onChange={(e) => setMonths((a) => a.map((v, j) => (j === i ? e.target.value : v)))} aria-label={`${m} budget`} />
                  </td>
                ))}
                <td className="num"><b>{n0(monthTotal)}</b></td>
              </tr>
              {prev && (
                <>
                  <tr><td className="sticky muted">{year - 1} budget</td>{prev.budget.map((v, i) => <td key={i} className="num muted">{n0(v)}</td>)}<td className="num muted">{n0(prevFyBudget)}</td></tr>
                  <tr><td className="sticky muted">{year - 1} actual</td>{prev.actual.map((v, i) => <td key={i} className="num muted">{v === null ? "" : n0(v)}</td>)}<td className={`num ${prevFyActual > prevFyBudget && prevFyBudget ? "neg" : "muted"}`}>{n0(prevFyActual)}</td></tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="cardhead" style={{ padding: "16px 18px 0", flexWrap: "wrap" }}>
          <h2>Work scope</h2>
          {items.length === 0 && monthTotal === 0 ? null : Math.abs(diff) < 1 ? (
            <span className="badge b-good">✓ Work scope reconciles to monthly budget</span>
          ) : (
            <span className="badge b-warn">⚠ Work scope {n0(workTotal)} vs monthly {n0(monthTotal)} — difference RM {n0(diff)}</span>
          )}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="dense">
            <thead>
              <tr><th>No.</th><th style={{ minWidth: 240 }}>Description of work</th><th>Type</th><th>Qty</th><th>Planned month</th><th>GL</th><th className="num">Budget (RM)</th><th style={{ minWidth: 260 }}>Justification</th><th></th></tr>
            </thead>
            <tbody>
              {items.map((w, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td><textarea rows={2} value={w.description} onChange={(e) => setItem(i, "description", e.target.value)} aria-label="Description" /></td>
                  <td>
                    <select value={w.type} onChange={(e) => setItem(i, "type", e.target.value)} style={{ minWidth: 110 }}>
                      {[...new Set(["Preventive", "Repair", "Replacement", "Inspection", "Other", w.type].filter(Boolean))].map((t) => <option key={t}>{t}</option>)}
                    </select>
                  </td>
                  <td><input type="text" value={w.qty} onChange={(e) => setItem(i, "qty", e.target.value)} style={{ width: 70 }} /></td>
                  <td><input type="text" value={w.planned_month} onChange={(e) => setItem(i, "planned_month", e.target.value)} style={{ width: 110 }} /></td>
                  <td><input type="text" value={w.gl} onChange={(e) => setItem(i, "gl", e.target.value)} style={{ width: 70 }} /></td>
                  <td><input type="text" inputMode="decimal" className="grid-input" value={w.budget} onChange={(e) => setItem(i, "budget", e.target.value)} style={{ width: 120 }} /></td>
                  <td><textarea rows={2} value={w.justification} onChange={(e) => setItem(i, "justification", e.target.value)} aria-label="Justification" /></td>
                  <td><button type="button" className="link" title="Remove this line" aria-label="Remove this line" style={{ color: "var(--bad)", fontSize: 16 }} onClick={() => setItems((a) => a.filter((_, j) => j !== i))}>✕</button></td>
                </tr>
              ))}
              <tr className="subtotal">
                <td colSpan={6}>TOTAL WORK-SCOPE BUDGET</td>
                <td className="num">{n0(workTotal)}</td>
                <td colSpan={2}><button type="button" onClick={() => setItems((a) => [...a, { ...BLANK }])}>+ Add line</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="savebar">
        <button className="primary" type="submit">Save {year} budget</button>
        <span className="small muted">Budget amounts can be left as “-” for lines with no cost this year.</span>
      </div>
    </div>
  );
}
