"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type L = { id: number; code: string; name: string; engineer: string; budget: number[]; actual: (number | null)[] };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const C_BUDGET = "#f47230";
const C_ACTUAL = "#257de0";
const nf0 = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
const n0 = (v: number) => nf0.format(Math.round(v));
const short = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return n0(v);
};
const rideName = (n: string) => n.match(/\(([^)]+)\)/)?.[1] ?? n;
const cum = (a: number[]) => {
  let s = 0;
  return a.map((v) => (s += v));
};

function niceTop(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/** One small-multiple card: monthly paired columns or cumulative lines. */
function Mini({ l, rpt, mode, top, year }: { l: L; rpt: number; mode: "monthly" | "cumulative"; top: number; year: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 300, H = 140, pad = { l: 34, r: 6, t: 8, b: 18 };
  const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const act = l.actual.map((v) => v ?? 0);
  const has = l.actual.map((v, i) => v !== null && i < rpt);
  const B = mode === "monthly" ? l.budget : cum(l.budget);
  const A = mode === "monthly" ? act : cum(act);
  const T = top || niceTop(Math.max(...B, ...A.filter((_, i) => has[i]), 1));
  const y = (v: number) => pad.t + ih - (Math.max(0, Math.min(v, T)) / T) * ih;
  const band = iw / 12;
  const bw = Math.max(2, (band - 4) / 2);
  const ytdB = l.budget.slice(0, rpt).reduce((s, v) => s + v, 0);
  const ytdA = act.slice(0, rpt).reduce((s, v) => s + v, 0);
  const diff = ytdA - ytdB;
  const fyB = l.budget.reduce((s, v) => s + v, 0);
  const lastA = Math.max(0, ...has.map((h, i) => (h ? i + 1 : 0)));
  return (
    <Link href={`/rides/${l.code}?year=${year}`} className="sm-card" title={`Open ${l.code}`}>
      <div className="sm-head">
        <b>{l.code}</b>
        <span>{rideName(l.name)}</span>
      </div>
      <div className="sm-kpi">
        <span>YTD {short(ytdA)} <em>of {short(ytdB)}</em></span>
        <span className={fyB && ytdA > fyB ? "over" : "under"} title="Utilization: YTD actual ÷ full-year budget">
          {fyB ? `${Math.round((ytdA / fyB) * 100)}% used` : diff > 0 ? "No budget" : "–"}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${l.code} budget vs actual`} onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(T * f)} y2={y(T * f)} stroke={f ? "#eeeeee" : "#c2c2c2"} />
            <text x={pad.l - 4} y={y(T * f) + 3} textAnchor="end" className="sm-tick">{short(T * f)}</text>
          </g>
        ))}
        {MONTHS.map((m, i) => (
          <g key={m} onMouseEnter={() => setHover(i)}>
            <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill={hover === i ? "rgba(0,0,0,.04)" : "transparent"} />
            {mode === "monthly" && (
              <>
                <rect x={pad.l + band * i + 1} y={y(B[i])} width={bw} height={y(0) - y(B[i])} fill={C_BUDGET} rx={1} />
                {has[i] && <rect x={pad.l + band * i + 1 + bw + 1} y={y(A[i])} width={bw} height={y(0) - y(A[i])} fill={C_ACTUAL} rx={1} />}
                {has[i] && A[i] > T && <text x={pad.l + band * i + band / 2} y={pad.t + 6} textAnchor="middle" className="sm-tick" fill={C_ACTUAL}>↑</text>}
              </>
            )}
            <text x={pad.l + band * i + band / 2} y={H - 5} textAnchor="middle" className="sm-tick" fontWeight={i + 1 === rpt ? 700 : 400}>{m[0]}</text>
          </g>
        ))}
        {mode === "cumulative" && (
          <>
            <path d={B.map((v, i) => `${i ? "L" : "M"}${pad.l + band * i + band / 2},${y(v)}`).join(" ")} fill="none" stroke={C_BUDGET} strokeWidth={2} />
            {lastA > 0 && <path d={A.slice(0, lastA).map((v, i) => `${i ? "L" : "M"}${pad.l + band * i + band / 2},${y(v)}`).join(" ")} fill="none" stroke={C_ACTUAL} strokeWidth={2} />}
          </>
        )}
        {hover !== null && (
          <g>
            <rect x={Math.min(W - 128, Math.max(pad.l, pad.l + band * hover - 40))} y={pad.t} width={122} height={34} fill="#fff" stroke="#c8c6c4" rx={2} />
            <text x={Math.min(W - 122, Math.max(pad.l + 6, pad.l + band * hover - 34))} y={pad.t + 13} className="sm-tip">
              {MONTHS[hover]} {mode === "cumulative" ? "(to date)" : ""} B {short(B[hover])}
            </text>
            <text x={Math.min(W - 122, Math.max(pad.l + 6, pad.l + band * hover - 34))} y={pad.t + 27} className="sm-tip" fill={C_ACTUAL}>
              Actual {has[hover] ? short(A[hover]) : "—"}
            </text>
          </g>
        )}
      </svg>
      {l.engineer && <div className="sm-eng">{l.engineer}</div>}
    </Link>
  );
}

export default function RideCharts({ lines, rpt, year }: { lines: L[]; rpt: number; year: number }) {
  const [mode, setMode] = useState<"monthly" | "cumulative">("monthly");
  const [scale, setScale] = useState<"own" | "shared">("own");
  const [sort, setSort] = useState<"var" | "util" | "budget" | "code">("var");

  const rows = useMemo(() => {
    const r = lines
      .map((l) => {
        const ytdB = l.budget.slice(0, rpt).reduce((s, v) => s + v, 0);
        const ytdA = l.actual.slice(0, rpt).reduce<number>((s, v) => s + (v ?? 0), 0);
        return { l, ytdB, ytdA, fy: l.budget.reduce((s, v) => s + v, 0) };
      })
      .filter((r) => r.fy !== 0 || r.ytdA !== 0);
    if (sort === "var") r.sort((a, b) => a.ytdA - a.ytdB - (b.ytdA - b.ytdB));
    if (sort === "util") r.sort((a, b) => (a.fy ? a.ytdA / a.fy : 9) - (b.fy ? b.ytdA / b.fy : 9));
    if (sort === "budget") r.sort((a, b) => b.fy - a.fy);
    return r;
  }, [lines, rpt, sort]);

  const shared = useMemo(() => {
    if (scale !== "shared") return 0;
    let m = 1;
    rows.forEach(({ l }) => {
      const act = l.actual.map((v, i) => (i < rpt ? v ?? 0 : 0));
      const B = mode === "monthly" ? l.budget : cum(l.budget);
      const A = mode === "monthly" ? act : cum(act);
      m = Math.max(m, ...B, ...A);
    });
    return niceTop(m);
  }, [rows, scale, mode, rpt]);

  // Overview: YTD plan vs actual per ride, paired horizontal bars.
  const maxYtd = Math.max(1, ...rows.map((r) => Math.max(r.ytdB, r.ytdA)));
  const total = rows.reduce((s, r) => ({ b: s.b + r.ytdB, a: s.a + r.ytdA }), { b: 0, a: 0 });
  const totalFy = rows.reduce((s, r) => s + r.fy, 0);

  return (
    <>
      <div className="va-controls">
        <div className="pbi-fcard">
          <span>Chart</span>
          <div className="pbi-seg">
            <button type="button" className={mode === "monthly" ? "on" : ""} onClick={() => setMode("monthly")}>Monthly</button>
            <button type="button" className={mode === "cumulative" ? "on" : ""} onClick={() => setMode("cumulative")}>Cumulative</button>
          </div>
        </div>
        <div className="pbi-fcard">
          <span>Y-axis</span>
          <div className="pbi-seg">
            <button type="button" className={scale === "own" ? "on" : ""} onClick={() => setScale("own")}>Each ride</button>
            <button type="button" className={scale === "shared" ? "on" : ""} onClick={() => setScale("shared")}>Same for all</button>
          </div>
        </div>
        <label className="pbi-fcard">
          <span>Order</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="var">Most under budget first</option>
            <option value="util">Lowest utilization first</option>
            <option value="budget">Biggest budget first</option>
            <option value="code">As in the tracker</option>
          </select>
        </label>
        <div className="pbi-legend" style={{ alignSelf: "center", marginLeft: "auto" }}>
          <span><i style={{ background: C_BUDGET }} />Budget</span>
          <span><i style={{ background: C_ACTUAL }} />Actual</span>
        </div>
      </div>

      <section className="pbi-visual">
        <header>
          <div>
            <h3>YTD {MONTHS[rpt - 1]} actual vs plan by ride (RM)</h3>
            <p>Total: actual {n0(total.a)} vs plan {n0(total.b)}{totalFy ? ` · ${Math.round((total.a / totalFy) * 100)}% utilized` : ""} · % = utilization (YTD actual ÷ full-year budget), same as Dashboard</p>
          </div>
        </header>
        <div className="ov-bars">
          {rows.map(({ l, ytdB, ytdA, fy }) => (
            <Link key={l.id} href={`/rides/${l.code}?year=${year}`} className="ov-row" title={`${l.code}: actual ${n0(ytdA)} vs YTD plan ${n0(ytdB)} · full-year budget ${n0(fy)}`}>
              <span className="c">{l.code}</span>
              <span className="bars">
                <span className="b" style={{ width: `${(ytdB / maxYtd) * 100}%` }} />
                <span className="a" style={{ width: `${(Math.max(0, ytdA) / maxYtd) * 100}%` }} />
              </span>
              <span className="v">
                {short(ytdA)} / {short(ytdB)}
                <em className={fy && ytdA > fy ? "over" : "under"} title="Utilization: YTD actual ÷ full-year budget">{fy ? ` · ${Math.round((ytdA / fy) * 100)}% used` : ""}</em>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="sm-grid">
        {rows.map(({ l }) => <Mini key={l.id} l={l} rpt={rpt} mode={mode} top={shared} year={year} />)}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Each card is one ride: orange = budget, blue = actual, up to {MONTHS[rpt - 1]}. Hover a month for figures; click a card to open the ride.
        With “Each ride” the scales differ, so compare shapes, not heights; switch to “Same for all” to compare sizes.
      </p>
    </>
  );
}
