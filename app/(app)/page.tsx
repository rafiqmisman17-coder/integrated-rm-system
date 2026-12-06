import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { getFiscalYear, getLines, listYears, reportMonthFor, totals, type LineRow } from "@/lib/data";
import { MONTHS } from "@/lib/constants";
import { currentYear, n0, pct, rm0 } from "@/lib/format";
import MonthlyChart from "@/components/MonthlyChart";
import UtilChart from "@/components/UtilChart";
import HBars from "@/components/HBars";
import StatusBadge from "@/components/StatusBadge";
import YearNav from "@/components/YearNav";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || (years.includes(currentYear()) ? currentYear() : years[0]);
  const [rpt, fy] = await Promise.all([reportMonthFor(year), getFiscalYear(year)]);
  const lines = await getLines(year, rpt);
  const rides = lines.filter((l) => l.section === "ride");
  const r494 = lines.filter((l) => l.section === "r494");
  const tR = totals(rides, rpt);
  const t4 = totals(r494, rpt);
  const tAll = totals(lines, rpt);
  const elapsed = rpt / 12;
  const count = (s: string) => rides.filter((r) => r.status === s).length;

  if (!lines.length)
    return (
      <div className="stack">
        <div className="pagehead"><h1>R&amp;M Budget Tracker</h1></div>
        <div className="card">
          <h2>No data yet</h2>
          <p className="muted">Start by uploading your Excel tracker. It loads the rides, budgets, work scope, monthly actuals and commentary for that year.</p>
          <Link href="/upload" className="btn primary">Upload Excel workbook</Link>
        </div>
      </div>
    );

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>R&amp;M Budget Tracker {year}</h1>
          <div className="sub">
            Cost centre 494 · year-to-date through <b>{MONTHS[rpt - 1]} {year}</b> ·{" "}
            <span className={`pill ${fy?.budget_status === "approved" ? "approved" : "draft"}`}>
              Budget {fy?.budget_status === "approved" ? "approved" : "draft"}
            </span>
          </div>
        </div>
        <div className="row">
          <YearNav years={years} year={year} base="/" />
          <Link href={`/actuals?year=${year}`} className="btn">Key in actuals</Link>
        </div>
      </div>

      {sp.imported && <div className="alert ok" style={{ margin: 0 }}>Workbook imported. Check a few numbers against your Excel before relying on it.</div>}

      <div className="grid g4">
        <div className="card tile">
          <div className="label">{year} budget · rides</div>
          <div className="value">{rm0(tR.fyBudget)}</div>
          <div className="foot">YTD plan {rm0(tR.ytdPlan)}</div>
        </div>
        <div className="card tile">
          <div className="label">YTD actual · rides</div>
          <div className="value">{rm0(tR.ytdActual)}</div>
          <div className="foot">+ R&amp;M 494 items: {rm0(t4.ytdActual)}</div>
        </div>
        <div className="card tile">
          <div className="label">YTD utilization</div>
          <div className="value">{tR.fyBudget ? pct(tR.ytdActual / tR.fyBudget) : "–"}</div>
          <div className="foot">
            {pct(elapsed)} of year elapsed · balance {rm0(tR.balance)}
          </div>
        </div>
        <div className="card tile">
          <div className="label">Watchlist</div>
          <div className="row" style={{ gap: 6, marginTop: 8 }}>
            <StatusBadge status="Over budget" /> <b>{count("Over budget")}</b>
          </div>
          <div className="row" style={{ gap: 6, marginTop: 6 }}>
            <StatusBadge status="Above plan" /> <b>{count("Above plan")}</b>
            <StatusBadge status="On track" /> <b>{count("On track")}</b>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="cardhead" style={{ padding: "16px 18px 0" }}>
          <h2>Rides — budget vs year-to-date actual</h2>
          <span className="small muted">Click a ride for monthly detail, work scope and commentary</span>
        </div>
        <LineTable lines={rides} year={year} totalLabel="TOTAL RIDES" t={tR} />
        <div className="section-title" style={{ padding: "18px 18px 0" }}>R&amp;M 494 — items without ride budget (actual only)</div>
        <LineTable lines={r494} year={year} totalLabel="SUBTOTAL R&M 494" t={t4} grand={{ label: "GSW TECHNICAL R&M (RIDES + R&M 494)", t: tAll }} />
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="cardhead"><h2>YTD utilization by ride</h2></div>
          <UtilChart rows={rides} elapsed={elapsed} year={year} />
        </div>
        <div className="card">
          <div className="cardhead"><h2>Top 10 rides by YTD spend</h2></div>
          <HBars items={rides.map((r) => ({ label: `${r.code} · ${short(r.name)}`, value: r.ytdActual, href: `/rides/${r.code}?year=${year}` }))} />
        </div>
      </div>

      <div className="card">
        <div className="cardhead">
          <h2>Rides — monthly actual vs monthly budget</h2>
          <Link href={`/budget?year=${year}`} className="small">Budget &amp; work scope</Link>
        </div>
        <MonthlyChart actual={tR.actual.map((v, i) => (tR.hasActual[i] ? v : 0))} budget={tR.budget} />
      </div>
    </div>
  );
}

function short(name: string) {
  const m = name.match(/\(([^)]+)\)/);
  return (m ? m[1] : name).slice(0, 26);
}

function LineTable({
  lines,
  year,
  totalLabel,
  t,
  grand,
}: {
  lines: LineRow[];
  year: number;
  totalLabel: string;
  t: ReturnType<typeof totals>;
  grand?: { label: string; t: ReturnType<typeof totals> };
}) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="dense">
        <thead>
          <tr>
            <th>Code</th><th>Name</th><th className="num">Budget</th><th className="num">YTD plan</th><th className="num">YTD actual</th>
            <th className="num">YTD balance</th><th className="num">Utilization</th><th>Status</th><th>Remarks</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.id}>
              <td className="code"><Link href={`/rides/${l.code}?year=${year}`}>{l.code}</Link></td>
              <td>{l.name}</td>
              <td className="num">{n0(l.fyBudget)}</td>
              <td className="num">{n0(l.ytdPlan)}</td>
              <td className="num">{n0(l.ytdActual)}</td>
              <td className={`num ${l.balance < 0 ? "neg" : ""}`}>{n0(l.balance)}</td>
              <td className="num">{l.util === null ? "" : pct(l.util)}</td>
              <td><StatusBadge status={l.status} /></td>
              <td className="small muted" style={{ maxWidth: 260 }}>{l.remarks}</td>
            </tr>
          ))}
          <tr className="subtotal">
            <td colSpan={2}>{totalLabel}</td>
            <td className="num">{n0(t.fyBudget)}</td>
            <td className="num">{n0(t.ytdPlan)}</td>
            <td className="num">{n0(t.ytdActual)}</td>
            <td className={`num ${t.balance < 0 ? "neg" : ""}`}>{n0(t.balance)}</td>
            <td className="num">{t.fyBudget ? pct(t.ytdActual / t.fyBudget) : ""}</td>
            <td colSpan={2}></td>
          </tr>
          {grand && (
            <tr className="grand">
              <td colSpan={2}>{grand.label}</td>
              <td className="num">{n0(grand.t.fyBudget)}</td>
              <td className="num">{n0(grand.t.ytdPlan)}</td>
              <td className="num">{n0(grand.t.ytdActual)}</td>
              <td className={`num ${grand.t.balance < 0 ? "neg" : ""}`}>{n0(grand.t.balance)}</td>
              <td className="num">{grand.t.fyBudget ? pct(grand.t.ytdActual / grand.t.fyBudget) : ""}</td>
              <td colSpan={2}></td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
