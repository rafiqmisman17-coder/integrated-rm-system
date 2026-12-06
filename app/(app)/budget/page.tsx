import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { getBudgets, getDashboard, listYears } from "@/lib/queries";
import { saveBudgets } from "@/app/actions";
import { MONTHS } from "@/lib/constants";
import { currentYear, pct, rm0 } from "@/lib/format";
import ActionForm from "@/components/ActionForm";

export default async function BudgetPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const year = Number(sp.year) || currentYear();
  const [budgets, d, years] = await Promise.all([getBudgets(year), getDashboard(year), listYears()]);
  const yearsShown = [...new Set([...years, currentYear() + 1])].sort((a, b) => b - a);
  const totalB = budgets.reduce((a, b) => a + b, 0);
  const totalA = d.monthlyActual.reduce((a, b) => a + b, 0);

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Budget {year}</h1>
          <div className="sub">Monthly R&amp;M budget. Leave a month blank for zero.</div>
        </div>
        <div className="row">
          {yearsShown.map((y) => (
            <Link key={y} href={`/budget?year=${y}`} className={`btn ${y === year ? "primary" : ""}`} style={{ padding: "6px 12px" }}>{y}</Link>
          ))}
        </div>
      </div>

      <ActionForm action={saveBudgets.bind(null, year)} key={year}>
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Month</th><th style={{ width: 220 }}>Budget (RM)</th><th className="num">Actual</th><th className="num">Variance</th><th className="num">Used</th></tr>
            </thead>
            <tbody>
              {MONTHS.map((m, i) => {
                const b = budgets[i];
                const a = d.monthlyActual[i];
                const v = b - a;
                return (
                  <tr key={m}>
                    <td>{m} {year}</td>
                    <td><input type="text" inputMode="decimal" name={`m${i + 1}`} defaultValue={b ? b.toFixed(2) : ""} placeholder="0.00" /></td>
                    <td className="num">{rm0(a)}</td>
                    <td className="num" style={{ color: b && v < 0 ? "var(--bad)" : undefined }}>{b ? (v < 0 ? "−" : "") + rm0(Math.abs(v)) : "–"}</td>
                    <td className="num">{b ? pct(a / b) : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td><td className="num" style={{ textAlign: "left" }}>{rm0(totalB)}</td>
                <td className="num">{rm0(totalA)}</td>
                <td className="num" style={{ color: totalB && totalB - totalA < 0 ? "var(--bad)" : undefined }}>{totalB ? (totalB - totalA < 0 ? "−" : "") + rm0(Math.abs(totalB - totalA)) : "–"}</td>
                <td className="num">{totalB ? pct(totalA / totalB) : "–"}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="primary" type="submit">Save budget</button>
          <span className="small muted">Negative variance (red) = over budget.</span>
        </div>
      </ActionForm>
    </div>
  );
}
