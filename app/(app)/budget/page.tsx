import Link from "next/link";
import ReportPage from "@/components/pbi/ReportPage";
import { requireAuth } from "@/lib/auth";
import { getFiscalYear, getLines, listYears, reportMonthFor } from "@/lib/data";
import { setBudgetStatus, startYear } from "@/app/actions";
import { MONTHS } from "@/lib/constants";
import { currentYear, n0, pct } from "@/lib/format";
import ActionForm from "@/components/ActionForm";
import YearNav from "@/components/YearNav";

const short = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return n0(v);
};

export default async function BudgetPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const next = currentYear() + 1;
  const navYears = [...new Set([next, ...years])].sort((a, b) => b - a);
  const year = Number(sp.year) || next;
  const prevYear = year - 1;
  const [rpt, prevRpt, fy] = await Promise.all([reportMonthFor(year), reportMonthFor(prevYear), getFiscalYear(year)]);
  const [lines, prevLines] = await Promise.all([getLines(year, rpt), getLines(prevYear, prevRpt)]);
  const rides = lines.filter((l) => l.section === "ride");
  const prevById = new Map(prevLines.map((l) => [l.id, l]));
  const hasBudget = rides.some((r) => r.fyBudget !== 0 || r.workCount > 0);
  const prevHasData = prevLines.some((l) => l.fyBudget !== 0);
  const tot = (f: (l: (typeof rides)[number]) => number) => rides.reduce((s, l) => s + f(l), 0);
  const totB = tot((l) => l.fyBudget);
  const totW = tot((l) => l.workTotal);
  const totPB = tot((l) => prevById.get(l.id)?.fyBudget ?? 0);
  const totPA = tot((l) => prevById.get(l.id)?.fyActual ?? 0);
  const approved = fy?.budget_status === "approved";
  const unreconciled = rides.filter((l) => l.workCount > 0 && Math.abs(l.workTotal - l.fyBudget) >= 1).length;

  return (
    <ReportPage
      title={<>Budget {year}</>}
      subtitle={<>Ride budgets: monthly phasing and work scope ·{" "}
            <span className={`pill ${approved ? "approved" : "draft"}`}>{approved ? "Approved" : "Draft"}</span>
            {fy?.note && <span className="muted"> · {fy.note}</span>}</>}
      actions={<><YearNav years={navYears} year={year} base="/budget" /></>}
    >

      {(!hasBudget || sp.restart) && prevHasData && (
        <div className="card" style={{ borderColor: "#9dc8f7" }}>
          <h2>{hasBudget ? `Re-start ${year} from ${prevYear}` : `Start the ${year} budget`}</h2>
          <p className="muted">
            Copies the ride list, work-scope lines and justifications from {prevYear} so you edit instead of retyping. The copy is marked{" "}
            <b>Draft</b> until you approve it.
          </p>
          <ActionForm action={startYear.bind(null, year)}>
            <input type="hidden" name="from" value={prevYear} />
            <div className="stack" style={{ gap: 8 }}>
              <label className="row" style={{ gap: 8 }}><input type="radio" name="mode" value="all" defaultChecked /> Copy {prevYear} budgets <b>and</b> work scope (amounts and monthly phasing), then adjust</label>
              <label className="row" style={{ gap: 8 }}><input type="radio" name="mode" value="scope" /> Copy work-scope lines only; leave every amount blank for re-pricing</label>
              <label className="row" style={{ gap: 8 }}><input type="radio" name="mode" value="blank" /> Start blank</label>
              {hasBudget && (
                <label className="f" style={{ width: 260 }}>This replaces {year}&apos;s budget. Type REPLACE<input type="text" name="confirm" autoComplete="off" /></label>
              )}
            </div>
            <div className="row" style={{ marginTop: 14 }}><button className="primary" type="submit">Create {year} draft</button></div>
          </ActionForm>
        </div>
      )}

      {hasBudget && (
        <div className="pbi-cards">
          <div className="pbi-card accent">
            <span>{year} rides budget</span>
            <b>{short(totB)}</b>
            <em>RM {n0(totB)}</em>
          </div>
          <div className="pbi-card">
            <span>Work-scope total</span>
            <b>{short(totW)}</b>
            <em className={Math.abs(totW - totB) >= 1 ? "bad" : "good"}>{Math.abs(totW - totB) >= 1 ? `Differs by RM ${n0(totW - totB)}` : "Matches monthly budget"}</em>
          </div>
          <div className="pbi-card">
            <span>vs {prevYear} budget</span>
            <b>{totPB ? `${totB - totPB >= 0 ? "+" : ""}${pct((totB - totPB) / totPB, 1)}` : "–"}</b>
            <em>{totPB ? `${totB - totPB >= 0 ? "+" : "−"}RM ${n0(Math.abs(totB - totPB))}` : `No ${prevYear} budget`}</em>
          </div>
          <div className="pbi-card">
            <span>{prevYear} actual{prevRpt < 12 ? ` (to ${MONTHS[prevRpt - 1]})` : ""}</span>
            <b>{prevHasData ? short(totPA) : "–"}</b>
            <em>{prevHasData && totPB ? `${pct(totPA / totPB)} of ${prevYear} budget used` : `No ${prevYear} data loaded`}</em>
          </div>
          <div className="pbi-card">
            <span>Rides to check</span>
            <b className={unreconciled ? "bad" : ""}>{unreconciled}</b>
            <em>Work scope ≠ monthly budget</em>
          </div>
        </div>
      )}

      {hasBudget && (
        <div className="row" style={{ justifyContent: "space-between" }}>
          <div className="small muted">
            {unreconciled ? <span className="badge b-warn">⚠ {unreconciled} ride(s) where work scope ≠ monthly budget</span> : <span className="badge b-good">✓ All work scopes reconcile</span>}
          </div>
          <div className="row">
            {prevHasData && <Link className="btn" href={`/budget?year=${year}&restart=1`}>Re-copy from {prevYear}…</Link>}
            <form action={setBudgetStatus.bind(null, year, approved ? "draft" : "approved")}>
              <button type="submit" className={approved ? "" : "primary"}>{approved ? "Mark as draft" : `Mark ${year} budget approved`}</button>
            </form>
          </div>
        </div>
      )}

      <div className="tablewrap">
        <table className="dense">
          <thead>
            <tr>
              <th>Code</th><th>Ride</th><th>Engineer</th>
              <th className="num">{year} budget</th><th className="num">Work scope</th><th>Check</th>
              <th className="num">{prevYear} budget</th><th className="num">{prevYear} actual{prevRpt < 12 ? ` (to ${MONTHS[prevRpt - 1]})` : ""}</th>
              <th className="num">vs {prevYear} budget</th><th></th>
            </tr>
          </thead>
          <tbody>
            {rides.map((l) => {
              const p = prevById.get(l.id);
              const ch = p && p.fyBudget ? (l.fyBudget - p.fyBudget) / p.fyBudget : null;
              const ok = Math.abs(l.workTotal - l.fyBudget) < 1;
              return (
                <tr key={l.id}>
                  <td className="code"><Link href={`/rides/${l.code}?year=${year}`}>{l.code}</Link></td>
                  <td>{l.name}</td>
                  <td className="small">{l.engineer}</td>
                  <td className="num"><b>{n0(l.fyBudget)}</b></td>
                  <td className="num">{l.workCount ? n0(l.workTotal) : ""}</td>
                  <td>{l.workCount === 0 && l.fyBudget === 0 ? "" : ok ? <span className="badge b-good">✓</span> : <span className="badge b-warn" title={`Difference RM ${n0(l.workTotal - l.fyBudget)}`}>⚠ {n0(l.workTotal - l.fyBudget)}</span>}</td>
                  <td className="num">{p ? n0(p.fyBudget) : ""}</td>
                  <td className={`num ${p && p.fyBudget && p.fyActual > p.fyBudget ? "neg" : ""}`}>{p ? n0(p.fyActual) : ""}</td>
                  <td className="num">{ch === null ? "" : `${ch > 0 ? "+" : ""}${pct(ch)}`}</td>
                  <td><Link href={`/budget/${l.code}?year=${year}`}>Edit</Link></td>
                </tr>
              );
            })}
            <tr className="grand">
              <td colSpan={3}>TOTAL RIDES</td>
              <td className="num">{n0(totB)}</td><td className="num">{n0(totW)}</td><td />
              <td className="num">{n0(totPB)}</td><td className="num">{n0(totPA)}</td>
              <td className="num">{totPB ? `${totB - totPB > 0 ? "+" : ""}${pct((totB - totPB) / totPB)}` : ""}</td><td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="small muted">
        {prevYear} actual in red = that ride spent more than its {prevYear} budget, so it's worth a look before you approve {year}.
        New ride or R&amp;M line? Add it in <Link href="/settings">Settings</Link>.
      </p>
    </ReportPage>
  );
}
