"use client";

import Link from "next/link";
import { derive } from "@/lib/calc";
import { ColumnChart, CumulativeChart, Donut, Visual } from "./PowerDashboard";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nf0 = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
const n0 = (v: number | null | undefined) => (v === null || v === undefined || !isFinite(v) ? "" : nf0.format(Math.round(v)));
const short = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return nf0.format(Math.round(v));
};
const pct = (v: number | null, d = 0) => (v === null || !isFinite(v) ? "–" : `${(v * 100).toFixed(d)}%`);

const STATUS_COLOR: Record<string, string> = { "Over budget": "#dc3c3d", "Above plan": "#fbb315", "On track": "#0aac23", "No budget": "#9a9a9a" };
const STATUS_ICON: Record<string, string> = { "Over budget": "▲", "Above plan": "●", "On track": "✓", "No budget": "!" };
const TYPE_COLORS = ["#257de0", "#00b894", "#6a4ce2", "#ee7fac", "#008a17"];

export type ReportItem = { id: number; seq: number; description: string; type: string; qty: string; planned_month: string; gl: string; budget: number | null; budget_text: string; justification: string };

export default function RideReport({
  code,
  name,
  engineer,
  section,
  remarks,
  year,
  years,
  rpt,
  budget,
  actual,
  prev,
  items,
}: {
  code: string;
  name: string;
  engineer: string;
  section: "ride" | "r494";
  remarks: string;
  year: number;
  years: number[];
  rpt: number;
  budget: number[];
  actual: (number | null)[];
  prev: { budget: number[]; actual: (number | null)[] } | null;
  items: ReportItem[];
}) {
  const d = derive(budget, actual, rpt);
  const elapsed = rpt / 12;
  const vsPlan = d.ytdPlan ? (d.ytdActual - d.ytdPlan) / d.ytdPlan : null;
  const workTotal = items.reduce((s, w) => s + (w.budget ?? 0), 0);
  const reconciles = Math.abs(workTotal - d.fyBudget) < 1;
  const byType = new Map<string, number>();
  items.forEach((w) => byType.set(w.type || "Unclassified", (byType.get(w.type || "Unclassified") ?? 0) + (w.budget ?? 0)));
  const typeData = [...byType.entries()].sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label, value, color: TYPE_COLORS[i % TYPE_COLORS.length] }));
  const prevFy = prev ? derive(prev.budget, prev.actual, 12) : null;
  const hasPrev = prevFy && (prevFy.fyBudget !== 0 || prevFy.fyActual !== 0);
  const maxItem = Math.max(1, ...items.map((w) => w.budget ?? 0));

  let cb = 0, ca = 0;
  const cumB = budget.map((v) => (cb += v));
  const cumA = actual.map((v) => (ca += v ?? 0));
  const rows: { label: string; vals: (number | null)[]; total: number | null; cls?: string; hideBlank?: boolean }[] = [
    { label: "Month budget", vals: budget, total: d.fyBudget },
    { label: "Month actual", vals: actual, total: d.fyActual },
    { label: "Variance (budget − actual)", vals: budget.map((b, i) => (actual[i] === null ? null : b - (actual[i] ?? 0))), total: d.fyBudget - d.fyActual, cls: "var" },
    { label: "Cumulative budget", vals: cumB, total: null, cls: "sub" },
    { label: "Cumulative actual", vals: cumA.map((v, i) => (actual[i] === null ? null : v)), total: null },
    { label: "Cumulative variance", vals: cumB.map((v, i) => (actual[i] === null ? null : v - cumA[i])), total: null, cls: "var" },
  ];
  if (hasPrev && prev) {
    rows.push({ label: `${year - 1} budget`, vals: prev.budget, total: prevFy!.fyBudget, cls: "sub" });
    rows.push({ label: `${year - 1} actual`, vals: prev.actual, total: prevFy!.fyActual });
  }

  return (
    <>
      <div className="pbi-titlebar" style={{ paddingTop: 18 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="pbi-title">{code} · {name.match(/\(([^)]+)\)/)?.[1] ?? name.replace(new RegExp(`^${code}[:\\s]*`), "")}</h1>
          <p className="pbi-subtitle">
            {engineer ? <>Engineer in charge: <b>{engineer}</b> · </> : null}
            {section === "r494" ? "R&M 494 item" : "Ride"} · FY{year} · YTD through {MONTHS[rpt - 1]}
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="pbi-yeartabs">
            {years.map((y) => (
              <Link key={y} href={`/rides/${code}?year=${y}`} className={y === year ? "on" : ""}>FY{y}</Link>
            ))}
          </div>
          <Link href={`/budget/${code}?year=${year}`} className="btn primary" style={{ borderRadius: 2 }}>Edit budget &amp; scope</Link>
        </div>
      </div>

      <div className="pbi-cards">
        <div className="pbi-card">
          <span>{year} budget</span>
          <b>{short(d.fyBudget)}</b>
          <em>RM {n0(d.fyBudget)}</em>
        </div>
        <div className="pbi-card">
          <span>YTD plan</span>
          <b>{short(d.ytdPlan)}</b>
          <em>Phased budget to {MONTHS[rpt - 1]}</em>
        </div>
        <div className="pbi-card accent">
          <span>YTD actual</span>
          <b>{short(d.ytdActual)}</b>
          <em className={vsPlan !== null && vsPlan > 0 ? "bad" : "good"}>
            {vsPlan === null ? "" : `${vsPlan > 0 ? "▲" : "▼"} ${pct(Math.abs(vsPlan), 1)} ${vsPlan > 0 ? "above" : "below"} plan`}
          </em>
        </div>
        <div className="pbi-card">
          <span>YTD balance</span>
          <b className={d.balance < 0 ? "bad" : ""}>{short(d.balance)}</b>
          <em>Budget − YTD actual</em>
        </div>
        <div className="pbi-card">
          <span>Utilization · status</span>
          <b>{pct(d.util)}</b>
          <div className="pbi-bullet" title={`${pct(d.util)} used · ${pct(elapsed)} of year elapsed`}>
            <span className="fill" style={{ width: `${Math.min(100, (d.util ?? 0) * 100)}%`, background: d.util !== null && d.util > elapsed ? "#f47230" : "#257de0" }} />
            <span className="mark" style={{ left: `${elapsed * 100}%` }} />
          </div>
          <em>
            {STATUS_ICON[d.status] ? (
              <span style={{ color: STATUS_COLOR[d.status], fontWeight: 600 }}>{STATUS_ICON[d.status]} {d.status}</span>
            ) : (
              d.status
            )}{" "}
            · {pct(elapsed)} of year
          </em>
        </div>
      </div>
      {remarks && <div className="pbi-note">Remarks: {remarks}</div>}

      <div className="pbi-grid g-2">
        <Visual title="Monthly budget vs actual (RM)">
          <ColumnChart budget={budget} actual={actual} rpt={rpt} />
        </Visual>
        <Visual title="Cumulative budget vs actual (RM)" sub="Gap between the lines = YTD headroom">
          <CumulativeChart budget={budget} actual={actual} rpt={rpt} />
        </Visual>
      </div>

      <Visual title="Monthly detail (RM)" sub={hasPrev ? `Includes ${year - 1} for comparison` : undefined}>
        <div className="pbi-matrix">
          <table className="pbi-monthly">
            <thead>
              <tr>
                <th className="stk"></th>
                {MONTHS.map((m, i) => <th key={m} className={`num ${i + 1 === rpt ? "rpt" : ""}`}>{m}</th>)}
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className={r.cls ?? ""}>
                  <td className="stk">{r.label}</td>
                  {r.vals.map((v, i) => (
                    <td key={i} className={`num ${r.cls === "var" && v !== null && v < 0 ? "neg" : ""} ${i + 1 > rpt ? "future" : ""}`}>{n0(v)}</td>
                  ))}
                  <td className={`num tot ${r.total !== null && r.total < 0 ? "neg" : ""}`}>{r.total === null ? "" : n0(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Visual>

      {section === "ride" && (
        <div className="pbi-grid g-scope">
          <Visual
            title={`${year} work scope`}
            sub={`${items.length} line${items.length === 1 ? "" : "s"} · total RM ${n0(workTotal)}`}
            actions={
              items.length ? (
                reconciles ? (
                  <span className="pbi-chip good">✓ Reconciles to monthly budget</span>
                ) : (
                  <span className="pbi-chip warn">⚠ Differs from monthly budget by RM {n0(workTotal - d.fyBudget)}</span>
                )
              ) : null
            }
          >
            {items.length ? (
              <div className="pbi-scope">
                {items.map((w) => (
                  <details key={w.id}>
                    <summary>
                      <span className="no">{w.seq}</span>
                      <span className="desc">
                        <b>{w.description}</b>
                        <small>{[w.type, w.qty, w.planned_month, w.gl && `GL ${w.gl}`].filter(Boolean).join(" · ")}</small>
                      </span>
                      <span className="amt">
                        <span className="bar"><span style={{ width: `${((w.budget ?? 0) / maxItem) * 100}%` }} /></span>
                        {w.budget === null ? w.budget_text || "–" : n0(w.budget)}
                      </span>
                    </summary>
                    {w.justification && <p>{w.justification}</p>}
                  </details>
                ))}
              </div>
            ) : (
              <div className="pbi-empty">No work-scope lines for {year}.</div>
            )}
          </Visual>
          <Visual title="Budget by maintenance type" sub="From the work-scope lines">
            {typeData.some((t) => t.value > 0) ? (
              <Donut data={typeData} center={short(workTotal)} centerSub="RM work scope" />
            ) : (
              <div className="pbi-empty">No priced work-scope lines.</div>
            )}
          </Visual>
        </div>
      )}
    </>
  );
}
