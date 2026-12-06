import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { getDashboard, listYears } from "@/lib/queries";
import { currentYear, pct, rm0, todayISO } from "@/lib/format";
import MonthlyChart from "@/components/MonthlyChart";
import HBars from "@/components/HBars";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || currentYear();
  const d = await getDashboard(year);

  const total = d.monthlyActual.reduce((a, b) => a + b, 0);
  const budgetYear = d.monthlyBudget.reduce((a, b) => a + b, 0);
  const isCurrent = year === currentYear();
  const monthsElapsed = isCurrent ? Number(todayISO().slice(5, 7)) : year < currentYear() ? 12 : 0;
  const budgetToDate = d.monthlyBudget.slice(0, monthsElapsed).reduce((a, b) => a + b, 0);
  const used = budgetToDate > 0 ? total / budgetToDate : NaN;
  const status =
    !isFinite(used) ? null : used > 1 ? ["b-bad", "▲ Over budget"] : used > 0.9 ? ["b-warn", "● Near limit"] : ["b-good", "✓ On track"];
  const overMonths = d.monthlyActual.filter((a, i) => d.monthlyBudget[i] > 0 && a > d.monthlyBudget[i]).length;

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>R&amp;M dashboard</h1>
          <div className="sub">Repair &amp; maintenance spend for {year}</div>
        </div>
        <div className="row">
          {years.map((y) => (
            <Link key={y} href={`/?year=${y}`} className={`btn ${y === year ? "primary" : ""}`} style={{ padding: "6px 12px" }}>
              {y}
            </Link>
          ))}
          <Link href="/entries/new" className="btn">+ New entry</Link>
        </div>
      </div>

      {d.entryCount === 0 && (
        <div className="alert info" style={{ margin: 0 }}>
          No entries for {year} yet. <Link href="/entries/new">Add an entry</Link>, <Link href="/import">paste from Excel</Link>, or
          load sample data in <Link href="/settings">Settings</Link> to try things out.
        </div>
      )}

      <div className="grid g4">
        <div className="card tile">
          <div className="label">Spend {year}</div>
          <div className="value">{rm0(total)}</div>
          <div className="foot">{d.entryCount} entries</div>
        </div>
        <div className="card tile">
          <div className="label">Budget used {isCurrent ? "(year to date)" : ""}</div>
          <div className="value">{isFinite(used) ? pct(used) : "–"}</div>
          <div className="foot">
            {status ? <span className={`badge ${status[0]}`}>{status[1]}</span> : <Link href={`/budget?year=${year}`}>Set a budget</Link>}
            {overMonths > 0 && <span style={{ marginLeft: 8 }}>{overMonths} month{overMonths > 1 ? "s" : ""} over</span>}
          </div>
        </div>
        <div className="card tile">
          <div className="label">Full-year budget</div>
          <div className="value">{budgetYear ? rm0(budgetYear) : "–"}</div>
          <div className="foot">{budgetYear ? `${rm0(budgetYear - total)} remaining` : "Not set"}</div>
        </div>
        <div className="card tile">
          <div className="label">Open items (not paid)</div>
          <div className="value">{d.open.count}</div>
          <div className="foot">
            <Link href={`/entries?year=${year}&status=open`}>{rm0(d.open.amount)} outstanding →</Link>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="cardhead">
          <h2>Monthly spend vs budget</h2>
          <Link href={`/budget?year=${year}`} className="small">Edit budget</Link>
        </div>
        <MonthlyChart actual={d.monthlyActual} budget={d.monthlyBudget} />
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="cardhead"><h2>Spend by ride / asset</h2><span className="small muted">Top 10</span></div>
          <HBars
            items={d.byRide.map((r) => ({ label: r.label, value: r.value, key: r.id === null ? "none" : String(r.id) }))}
            hrefFor={(it) => (it.key ? `/entries?year=${year}&ride=${it.key}` : null)}
          />
        </div>
        <div className="card">
          <div className="cardhead"><h2>Spend by category</h2></div>
          <HBars
            items={d.byCategory.map((c) => ({ label: c.label, value: c.value, key: c.label }))}
            hrefFor={(it) => (it.key ? `/entries?year=${year}&category=${encodeURIComponent(it.key)}` : null)}
          />
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="cardhead" style={{ padding: "16px 18px 0" }}><h2>Top vendors</h2></div>
        {d.byVendor.length ? (
          <table>
            <thead>
              <tr><th>Vendor</th><th className="num">Entries</th><th className="num">Spend</th><th className="num">Share</th></tr>
            </thead>
            <tbody>
              {d.byVendor.map((v) => (
                <tr key={v.label}>
                  <td><Link href={`/entries?year=${year}&q=${encodeURIComponent(v.label)}`}>{v.label}</Link></td>
                  <td className="num">{v.count}</td>
                  <td className="num">{rm0(v.value)}</td>
                  <td className="num">{pct(v.value / (total || 1), 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">No vendors yet.</div>
        )}
      </div>
    </div>
  );
}
