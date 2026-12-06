import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getCommentary, getLineByCode, getLines, getWorkItems, listYears, reportMonthFor } from "@/lib/data";
import { saveCommentary } from "@/app/actions";
import { MONTHS } from "@/lib/constants";
import { currentYear, n0, pct, rm0 } from "@/lib/format";
import ActionForm from "@/components/ActionForm";
import StatusBadge from "@/components/StatusBadge";
import YearNav from "@/components/YearNav";
import WorkScopeTable from "@/components/WorkScopeTable";

export default async function RidePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const { code } = await params;
  const sp = await searchParams;
  const line = await getLineByCode(decodeURIComponent(code));
  if (!line) notFound();
  const years = await listYears();
  const year = Number(sp.year) || currentYear();
  const rpt = await reportMonthFor(year);
  const prevRpt = await reportMonthFor(year - 1);
  const [all, prevAll, items, comments] = await Promise.all([
    getLines(year, rpt, { includeInactive: true }),
    getLines(year - 1, prevRpt, { includeInactive: true }),
    getWorkItems(line.id, year),
    getCommentary(line.id, year),
  ]);
  const l = all.find((x) => x.id === line.id)!;
  const prev = prevAll.find((x) => x.id === line.id);
  const hasPrev = prev && (prev.fyBudget > 0 || prev.fyActual !== 0);

  const cum = (a: (number | null)[]) => {
    let s = 0;
    return a.map((v) => (s += v ?? 0));
  };
  const cb = cum(l.budget);
  const ca = cum(l.actual);
  const workTotal = items.reduce((s, w) => s + (w.budget ?? 0), 0);

  const Row = ({ label, vals, total, cls = "", hide }: { label: string; vals: (number | null)[]; total?: number | null; cls?: string; hide?: boolean[] }) => (
    <tr className={cls}>
      <td className="sticky">{label}</td>
      {vals.map((v, i) => (
        <td key={i} className={`num ${v !== null && v < 0 ? "neg" : ""}`}>{hide?.[i] ? "" : n0(v)}</td>
      ))}
      <td className={`num ${total != null && total < 0 ? "neg" : ""}`}><b>{total == null ? "" : n0(total)}</b></td>
    </tr>
  );
  const noActual = l.actual.map((v) => v === null);

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>{l.code} · {l.name}</h1>
          <div className="sub">
            {l.engineer ? <>Engineer in charge: <b>{l.engineer}</b> · </> : null}
            {l.section === "r494" ? "R&M 494 item (actual only)" : "Ride"} · <Link href="/">← Dashboard</Link>
          </div>
        </div>
        <div className="row">
          <YearNav years={years} year={year} base={`/rides/${l.code}`} />
          <Link className="btn primary" href={`/budget/${l.code}?year=${year}`}>Edit {year} budget &amp; work scope</Link>
        </div>
      </div>

      <div className="grid g4">
        <div className="card tile"><div className="label">{year} budget</div><div className="value">{rm0(l.fyBudget)}</div><div className="foot">YTD plan {rm0(l.ytdPlan)}</div></div>
        <div className="card tile"><div className="label">YTD actual (to {MONTHS[rpt - 1]})</div><div className="value">{rm0(l.ytdActual)}</div><div className="foot">Balance <span className={l.balance < 0 ? "neg" : ""}>{rm0(l.balance)}</span></div></div>
        <div className="card tile"><div className="label">Utilization</div><div className="value">{l.util === null ? "–" : pct(l.util)}</div><div className="foot">{pct(rpt / 12)} of year elapsed</div></div>
        <div className="card tile"><div className="label">Status</div><div style={{ margin: "10px 0 6px" }}><StatusBadge status={l.status} /></div><div className="foot">{l.remarks}</div></div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="cardhead" style={{ padding: "16px 18px 0" }}><h2>Monthly (RM)</h2></div>
        <div style={{ overflowX: "auto" }}>
          <table className="dense">
            <thead><tr><th className="sticky"></th>{MONTHS.map((m) => <th key={m} className="num">{m}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>
              <Row label="Month budget" vals={l.budget} total={l.fyBudget} />
              <Row label="Month actual" vals={l.actual} total={l.fyActual} />
              <Row label="Variance (budget − actual)" vals={l.budget.map((b, i) => b - (l.actual[i] ?? 0))} hide={noActual} total={l.fyBudget - l.fyActual} />
              <Row label="Cumulative budget" vals={cb} total={null} cls="subtotal" />
              <Row label="Cumulative actual" vals={ca} hide={noActual} total={null} />
              <Row label="Cumulative variance" vals={cb.map((b, i) => b - ca[i])} hide={noActual} total={null} />
              {hasPrev && <Row label={`${year - 1} actual`} vals={prev!.actual} total={prev!.fyActual} cls="subtotal" />}
              {hasPrev && <Row label={`${year - 1} budget`} vals={prev!.budget} total={prev!.fyBudget} />}
            </tbody>
          </table>
        </div>
      </div>

      {l.section === "ride" && (
        <div className="card" style={{ padding: 0 }}>
          <div className="cardhead" style={{ padding: "16px 18px 0" }}>
            <h2>{year} work scope</h2>
            <ReconcileNote workTotal={workTotal} monthTotal={l.fyBudget} count={items.length} />
          </div>
          <WorkScopeTable items={items} />
        </div>
      )}

      <div className="card">
        <h2>Monthly commentary {year}</h2>
        <ActionForm action={saveCommentary.bind(null, l.id, year)} key={`${l.id}-${year}`}>
          <div className="stack" style={{ gap: 10 }}>
            {MONTHS.map((m, i) => (
              <label key={m} className="row" style={{ alignItems: "flex-start", gap: 12 }}>
                <span style={{ width: 36, fontWeight: 600, paddingTop: 8 }}>{m}</span>
                <textarea className="comment" name={`c${i + 1}`} defaultValue={comments[i]} rows={comments[i] ? Math.min(10, comments[i].split("\n").length + 1) : 1} style={{ flex: 1 }} />
              </label>
            ))}
          </div>
          <div className="row" style={{ marginTop: 12 }}><button className="primary" type="submit">Save commentary</button></div>
        </ActionForm>
      </div>
    </div>
  );
}

function ReconcileNote({ workTotal, monthTotal, count }: { workTotal: number; monthTotal: number; count: number }) {
  if (!count) return <span className="small muted">No work-scope lines.</span>;
  const diff = workTotal - monthTotal;
  return Math.abs(diff) < 1 ? (
    <span className="badge b-good">✓ Work scope reconciles to monthly budget</span>
  ) : (
    <span className="badge b-warn">⚠ Work scope ≠ monthly budget by RM {n0(diff)}</span>
  );
}
