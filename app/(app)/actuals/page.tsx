import Link from "next/link";
import ReportPage from "@/components/pbi/ReportPage";
import { requireAuth } from "@/lib/auth";
import { getGeneralSpares, getLines, getWeeklyIssues, listYears, reportMonthFor, totals, type LineRow } from "@/lib/data";
import { saveActuals } from "@/app/actions";
import { MONTHS } from "@/lib/constants";
import { currentYear, inputVal, n0, todayISO } from "@/lib/format";
import { weekStart } from "@/lib/week";
import WeeklyTracking from "@/components/pbi/WeeklyTracking";
import SparesView from "@/components/pbi/SparesView";
import ActionForm from "@/components/ActionForm";
import PasteGrid from "@/components/PasteGrid";
import YearNav from "@/components/YearNav";
import RideCharts from "@/components/pbi/RideCharts";

export default async function ActualsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || currentYear();
  const view = sp.view === "budget" ? "budget" : sp.view === "chart" ? "chart" : sp.view === "week" ? "week" : sp.view === "spares" ? "spares" : "actual";
  const today = todayISO();
  const week = weekStart(/^\d{4}-\d{2}-\d{2}$/.test(sp.week ?? "") ? sp.week : today);
  const issues = view === "week" ? await getWeeklyIssues(week) : [];
  const spares = view === "spares" ? await getGeneralSpares(year) : [];
  const rpt = await reportMonthFor(year);
  const lines = await getLines(year, rpt);
  const rides = lines.filter((l) => l.section === "ride");
  const r494 = lines.filter((l) => l.section === "r494");
  const tAll = totals(lines, rpt);
  let row = 0;

  const Rows = ({ list }: { list: LineRow[] }) => (
    <>
      {list.map((l) => {
        const r = row++;
        return (
          <tr key={l.id}>
            <td className="sticky code" title={l.name}>
              <Link href={`/rides/${l.code}?year=${year}`}>{l.code}</Link>
              <input type="hidden" name={`label_${l.id}`} value={l.code} />
            </td>
            {MONTHS.map((m, i) => (
              <td key={m}>
                <input
                  type="text"
                  inputMode="decimal"
                  name={`a_${l.id}_${i + 1}`}
                  defaultValue={inputVal(l.actual[i])}
                  data-r={r}
                  data-c={i}
                  className={`grid-input ${l.actual[i] === null ? "blank" : ""} ${i + 1 > rpt ? "future" : ""}`}
                  aria-label={`${l.code} ${m}`}
                />
              </td>
            ))}
            <td className="num">{n0(l.fyActual)}</td>
            <td><input type="text" name={`r_${l.id}`} defaultValue={l.remarks} style={{ minWidth: 200 }} aria-label={`${l.code} remarks`} /></td>
          </tr>
        );
      })}
    </>
  );

  return (
    <ReportPage
      title={view === "week" ? <>Weekly tracking</> : view === "spares" ? <>General M&amp;E Spare Parts {year}</> : <>{view === "budget" ? "Monthly budget" : view === "chart" ? "Actual vs budget by ride" : "Monthly actuals"} {year}</>}
      subtitle={
        view === "spares" ? (
          <>The General M&amp;E Spare Parts line from every ride&apos;s work scope, in one list. View only.</>
        ) : view === "week" ? (
          <>Saturday–Friday weeks for the weekly meeting: budget snapshot and the issues that need management support.</>
        ) : view === "chart" ? (
          <>Each ride&apos;s monthly actual against its phased budget, YTD through {MONTHS[rpt - 1]}.</>
        ) : view === "budget" ? (
          <>Phased budget by ride and month, read only. To change a budget, use <Link href={`/budget?year=${year}`}>Budget &amp; work scope</Link>.</>
        ) : (
          <>The yellow cells from your Dashboard sheet. Paste a block copied from Excel into any cell and it fills across and down.</>
        )
      }
      actions={<><YearNav years={years} year={year} base="/actuals" extra={view === "actual" ? "" : `&view=${view}`} /></>}
    >
      <nav className="pbi-pagetabs" aria-label="Monthly views">
        <Link href={`/actuals?year=${year}`} className={view === "actual" ? "on" : ""}>Monthly actuals</Link>
        <Link href={`/actuals?year=${year}&view=budget`} className={view === "budget" ? "on" : ""}>Monthly budget <span>read only</span></Link>
        <Link href={`/actuals?year=${year}&view=chart`} className={view === "chart" ? "on" : ""}>Charts by ride</Link>
        <Link href={`/actuals?year=${year}&view=week`} className={view === "week" ? "on" : ""}>Weekly tracking <span>Sat–Fri</span></Link>
        <Link href={`/actuals?year=${year}&view=spares`} className={view === "spares" ? "on" : ""}>General M&amp;E Spare Parts <span>view only</span></Link>
      </nav>

      {view === "spares" ? (
        <SparesView items={spares} lines={lines} year={year} />
      ) : view === "week" ? (
        <WeeklyTracking
          key={week}
          year={year}
          rpt={rpt}
          week={week}
          today={today}
          issues={issues}
          lines={lines.map((l) => ({ id: l.id, code: l.code, name: l.name, section: l.section, engineer: l.engineer, budget: l.budget, actual: l.actual }))}
        />
      ) : view === "chart" ? (
        <RideCharts
          year={year}
          rpt={rpt}
          lines={rides.map((l) => ({ id: l.id, code: l.code, name: l.name, engineer: l.engineer, budget: l.budget, actual: l.actual }))}
        />
      ) : view === "budget" ? (
        <BudgetView lines={lines} year={year} rpt={rpt} />
      ) : !lines.length ? (
        <div className="card">No rides set up yet. <Link href="/upload">Upload your workbook</Link> or add rides in <Link href="/settings">Settings</Link>.</div>
      ) : (
        <ActionForm action={saveActuals.bind(null, year)} key={year}>
          <div className="card row" style={{ marginBottom: 12, alignItems: "end" }}>
            <label className="f" style={{ width: 200 }}>Reporting month (YTD through)
              <select name="report_month" defaultValue={rpt}>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m} {year}</option>)}
              </select>
            </label>
            <p className="small muted" style={{ margin: 0, maxWidth: 520 }}>
              Dashboard YTD figures and statuses count months up to this one. Blank cell = not keyed in yet; 0 = nothing spent.
            </p>
          </div>
          <PasteGrid>
            <div className="tablewrap">
              <table className="keyin">
                <thead>
                  <tr>
                    <th className="sticky">Code</th>
                    {MONTHS.map((m) => <th key={m} className="num">{m}</th>)}
                    <th className="num">Total FY</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  <tr><td colSpan={15} className="section-title" style={{ paddingLeft: 10 }}>Rides</td></tr>
                  <Rows list={rides} />
                  <tr><td colSpan={15} className="section-title" style={{ paddingLeft: 10, paddingTop: 14 }}>R&amp;M 494</td></tr>
                  <Rows list={r494} />
                  <tr className="grand">
                    <td className="sticky">Total</td>
                    {tAll.actual.map((v, i) => <td key={i} className="num">{tAll.hasActual[i] ? n0(v) : ""}</td>)}
                    <td className="num">{n0(tAll.fyActual)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </PasteGrid>
          <div className="savebar">
            <button className="primary" type="submit">Save actuals</button>
            <span className="small muted">Totals refresh after saving.</span>
          </div>
        </ActionForm>
      )}
    </ReportPage>
  );
}

function BudgetView({ lines, year, rpt }: { lines: LineRow[]; year: number; rpt: number }) {
  const rides = lines.filter((l) => l.section === "ride" && (l.fyBudget !== 0 || l.active));
  const r494 = lines.filter((l) => l.section === "r494");
  const month = MONTHS.map((_, i) => rides.reduce((s, l) => s + l.budget[i], 0));
  const fy = month.reduce((a, b) => a + b, 0);
  const ytd = month.slice(0, rpt).reduce((a, b) => a + b, 0);
  const maxCell = Math.max(1, ...rides.flatMap((l) => l.budget));
  const shade = (v: number) => (v > 0 ? { background: `rgba(37,125,224,${(0.05 + 0.35 * Math.sqrt(v / maxCell)).toFixed(3)})` } : undefined);
  if (!rides.length) return <div className="card">No ride budgets for {year} yet. Set them up in <Link href={`/budget?year=${year}`}>Budget &amp; work scope</Link>.</div>;
  return (
    <>
      <div className="pbi-cards c4">
        <div className="pbi-card accent"><span>{year} rides budget</span><b>{n0(fy)}</b><em>RM, full year</em></div>
        <div className="pbi-card"><span>YTD plan to {MONTHS[rpt - 1]}</span><b>{n0(ytd)}</b><em>{fy ? `${Math.round((ytd / fy) * 100)}% of the year's budget` : ""}</em></div>
        <div className="pbi-card"><span>Biggest month</span><b>{MONTHS[month.indexOf(Math.max(...month))]}</b><em>RM {n0(Math.max(...month))}</em></div>
        <div className="pbi-card"><span>Remaining after {MONTHS[rpt - 1]}</span><b>{n0(fy - ytd)}</b><em>{12 - rpt} month{12 - rpt === 1 ? "" : "s"} left</em></div>
      </div>
      <div className="tablewrap">
        <table className="budgetview">
          <thead>
            <tr>
              <th className="sticky">Code</th>
              <th>Ride</th>
              {MONTHS.map((m, i) => <th key={m} className={`num ${i + 1 === rpt ? "rpt" : ""}`}>{m}</th>)}
              <th className="num">Total FY</th>
              <th className="num">YTD plan</th>
            </tr>
          </thead>
          <tbody>
            {rides.map((l) => (
              <tr key={l.id}>
                <td className="sticky code"><Link href={`/rides/${l.code}?year=${year}`}>{l.code}</Link></td>
                <td className="nm" title={l.engineer ? `Engineer in charge: ${l.engineer}` : undefined}>{l.name.match(/\(([^)]+)\)/)?.[1] ?? l.name}</td>
                {l.budget.map((v, i) => (
                  <td key={i} className={`num ${i + 1 > rpt ? "future" : ""}`} style={shade(v)}>{v ? n0(v) : <span className="muted">–</span>}</td>
                ))}
                <td className="num tot">{n0(l.fyBudget)}</td>
                <td className="num">{n0(l.ytdPlan)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="grand">
              <td className="sticky">Total</td>
              <td>{rides.length} rides</td>
              {month.map((v, i) => <td key={i} className="num">{n0(v)}</td>)}
              <td className="num">{n0(fy)}</td>
              <td className="num">{n0(ytd)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Darker blue = bigger monthly budget. Grey figures are months after the reporting month ({MONTHS[rpt - 1]}).
        {r494.length ? ` R&M 494 items (${r494.map((l) => l.code).join(", ")}) have no budget, so they're not listed.` : ""}
      </p>
    </>
  );
}
