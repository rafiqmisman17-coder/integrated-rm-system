"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { derive, type Status } from "@/lib/calc";

/* ------------------------------------------------------------------ types */

export type DashLine = {
  id: number;
  code: string;
  name: string;
  section: "ride" | "r494";
  engineer: string;
  remarks: string;
  budget: number[];
  actual: (number | null)[];
};

type Row = DashLine & ReturnType<typeof derive>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const C_ACTUAL = "#257de0";
const C_BUDGET = "#f47230";
const C_R494 = "#00b894";
const STATUS_COLOR: Record<string, string> = {
  "Over budget": "#dc3c3d",
  "Above plan": "#fbb315",
  "On track": "#0aac23",
  "No budget": "#9a9a9a",
};
const STATUS_ICON: Record<string, string> = { "Over budget": "▲", "Above plan": "●", "On track": "✓", "No budget": "!" };

/* ------------------------------------------------------------- formatting */

const nf0 = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
const n0 = (v: number) => nf0.format(Math.round(v));
const short = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return n0(v);
};
const pct = (v: number | null, d = 0) => (v === null || !isFinite(v) ? "–" : `${(v * 100).toFixed(d)}%`);
const rideShort = (name: string) => (name.match(/\(([^)]+)\)/)?.[1] ?? name).replace(/^\((.*)\)$/, "$1");

/* ------------------------------------------------------------- utilities */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function niceMax(v: number, ticks = 4) {
  if (v <= 0) return { top: 1, step: 0.25 };
  const raw = v / ticks;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / p;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  return { top: Math.ceil(v / step) * step, step };
}

type Tip = { x: number; y: number; title: string; rows: [string, string, string?][] } | null;

function Tooltip({ tip }: { tip: Tip }) {
  if (!tip) return null;
  return (
    <div className="pbi-tip" style={{ left: tip.x, top: tip.y }}>
      <b>{tip.title}</b>
      {tip.rows.map(([k, v, c], i) => (
        <div key={i} className="r">
          <span>
            {c && <i style={{ background: c }} />}
            {k}
          </span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

export function Visual({ title, sub, children, className = "", actions }: { title: string; sub?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={`pbi-visual ${className}`}>
      <header>
        <div>
          <h3>{title}</h3>
          {sub && <p>{sub}</p>}
        </div>
        {actions}
      </header>
      <div className="pbi-body">{children}</div>
    </section>
  );
}

export function Legend({ items }: { items: ([string, string] | [string, string, "box" | "line"])[] }) {
  return (
    <div className="pbi-legend">
      {items.map(([label, color, kind]) => (
        <span key={label}>
          <i style={kind === "line" ? { height: 2, width: 14, background: color, borderRadius: 0 } : { background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------- clustered column */

export function ColumnChart({ budget, actual, rpt, onPick }: { budget: number[]; actual: (number | null)[]; rpt: number; onPick?: (m: number) => void }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip>(null);
  const [hover, setHover] = useState<number | null>(null);
  const h = 240;
  const pad = { l: 46, r: 6, t: 10, b: 24 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const { top, step } = niceMax(Math.max(...budget, ...actual.map((v) => v ?? 0)));
  const y = (v: number) => pad.t + ih - (Math.max(0, v) / top) * ih;
  const band = iw / 12;
  const bw = Math.max(3, Math.min(16, (band - 8) / 2));
  const ticks: number[] = [];
  for (let t = 0; t <= top + 1e-9; t += step) ticks.push(t);
  const r = Math.min(4, bw / 2);
  const bar = (x: number, v: number) => {
    const yy = y(v);
    const hh = y(0) - yy;
    if (hh <= 0) return "";
    const rr = Math.min(r, hh);
    return `M${x},${y(0)} V${yy + rr} Q${x},${yy} ${x + rr},${yy} H${x + bw - rr} Q${x + bw},${yy} ${x + bw},${yy + rr} V${y(0)} Z`;
  };
  return (
    <div ref={ref} className="pbi-chart" onMouseLeave={() => { setTip(null); setHover(null); }}>
      <Legend items={[["Budget", C_BUDGET], ["Actual", C_ACTUAL]]} />
      <svg width={w} height={h} role="img" aria-label="Monthly budget and actual">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t ? "#e7e7e7" : "#c2c2c2"} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="pbi-tick">{short(t)}</text>
          </g>
        ))}
        {MONTHS.map((m, i) => {
          const x0 = pad.l + band * i + (band - (bw * 2 + 2)) / 2;
          const a = actual[i];
          const dim = hover !== null && hover !== i;
          return (
            <g
              key={m}
              opacity={dim ? 0.4 : 1}
              onMouseMove={(e) => {
                setHover(i);
                const b = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                const v = budget[i] - (a ?? 0);
                setTip({
                  x: Math.min(Math.max(e.clientX - b.left, 90), w - 90),
                  y: y(Math.max(budget[i], a ?? 0)) + 6,
                  title: `${m}${i + 1 > rpt ? " (after reporting month)" : ""}`,
                  rows: [
                    ["Budget", n0(budget[i]), C_BUDGET],
                    ["Actual", a === null ? "not keyed in" : n0(a), C_ACTUAL],
                    ...(a !== null && budget[i] ? ([[v < 0 ? "Over by" : "Under by", n0(Math.abs(v))]] as [string, string][]) : []),
                  ],
                });
              }}
              onClick={() => onPick?.(i + 1)}
              style={{ cursor: onPick ? "pointer" : "default" }}
            >
              <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill="transparent" />
              <path d={bar(x0, budget[i])} fill={C_BUDGET} />
              {a !== null && <path d={bar(x0 + bw + 2, a)} fill={C_ACTUAL} />}
              <text x={pad.l + band * i + band / 2} y={h - 6} textAnchor="middle" className="pbi-tick" fontWeight={i + 1 === rpt ? 700 : 400}>
                {band < 30 ? m[0] : m}
              </text>
            </g>
          );
        })}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

/* -------------------------------------------------------- cumulative line */

export function CumulativeChart({ budget, actual, rpt }: { budget: number[]; actual: (number | null)[]; rpt: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<Tip>(null);
  const [hover, setHover] = useState<number | null>(null);
  const h = 240;
  const pad = { l: 46, r: 14, t: 10, b: 24 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  let s = 0;
  const cb = budget.map((v) => (s += v));
  s = 0;
  const lastActual = Math.min(rpt, actual.reduce<number>((m, v, i) => (v !== null ? i + 1 : m), 0)) || rpt;
  const ca = actual.map((v) => (s += v ?? 0));
  const { top, step } = niceMax(Math.max(...cb, ...ca.slice(0, lastActual)));
  const x = (i: number) => pad.l + (iw / 11) * i;
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const path = (a: number[], n: number) => a.slice(0, n).map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ");
  const ticks: number[] = [];
  for (let t = 0; t <= top + 1e-9; t += step) ticks.push(t);
  return (
    <div ref={ref} className="pbi-chart" onMouseLeave={() => { setTip(null); setHover(null); }}>
      <Legend items={[["Cumulative budget", C_BUDGET, "line"], ["Cumulative actual", C_ACTUAL, "line"]]} />
      <svg
        width={w}
        height={h}
        role="img"
        aria-label="Cumulative budget against cumulative actual"
        onMouseMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          const i = Math.max(0, Math.min(11, Math.round((e.clientX - b.left - pad.l) / (iw / 11))));
          setHover(i);
          const rows: [string, string, string?][] = [["Cumulative budget", n0(cb[i]), C_BUDGET]];
          if (i < lastActual) rows.push(["Cumulative actual", n0(ca[i]), C_ACTUAL], [cb[i] - ca[i] < 0 ? "Ahead of plan by" : "Headroom", n0(Math.abs(cb[i] - ca[i]))]);
          setTip({ x: Math.min(Math.max(x(i), 100), w - 100), y: y(Math.max(cb[i], i < lastActual ? ca[i] : 0)) + 8, title: `Through ${MONTHS[i]}`, rows });
        }}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t ? "#e7e7e7" : "#c2c2c2"} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="pbi-tick">{short(t)}</text>
          </g>
        ))}
        {MONTHS.map((m, i) => (
          <text key={m} x={x(i)} y={h - 6} textAnchor="middle" className="pbi-tick">{iw / 11 < 30 ? m[0] : m}</text>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke="#c2c2c2" />}
        <path d={path(cb, 12)} fill="none" stroke={C_BUDGET} strokeWidth={2} />
        <path d={path(ca, lastActual)} fill="none" stroke={C_ACTUAL} strokeWidth={2} />
        <circle cx={x(lastActual - 1)} cy={y(ca[lastActual - 1])} r={4} fill={C_ACTUAL} stroke="#fff" strokeWidth={2} />
        <text x={x(lastActual - 1) + 8} y={y(ca[lastActual - 1]) + 4} className="pbi-tick" fill="#191919">{short(ca[lastActual - 1])}</text>
        {hover !== null && (
          <>
            <circle cx={x(hover)} cy={y(cb[hover])} r={4} fill={C_BUDGET} stroke="#fff" strokeWidth={2} />
            {hover < lastActual && <circle cx={x(hover)} cy={y(ca[hover])} r={4} fill={C_ACTUAL} stroke="#fff" strokeWidth={2} />}
          </>
        )}
      </svg>
      <Tooltip tip={tip} />
    </div>
  );
}

/* ------------------------------------------------------- bar by ride */

function RideBars({ rows, selected, onToggle }: { rows: Row[]; selected: Set<string>; onToggle: (code: string) => void }) {
  const [tip, setTip] = useState<Tip>(null);
  const ref = useRef<HTMLDivElement>(null);
  const data = [...rows].filter((r) => r.ytdActual !== 0 || r.fyBudget !== 0).sort((a, b) => b.ytdActual - a.ytdActual);
  const max = Math.max(1, ...data.map((d) => Math.max(d.ytdActual, d.fyBudget)));
  if (!data.length) return <div className="pbi-empty">No data for this filter</div>;
  return (
    <div ref={ref} className="pbi-bars" onMouseLeave={() => setTip(null)}>
      <Legend items={[["YTD actual", C_ACTUAL], ["Full-year budget", "#191919", "line"]]} />
      {data.map((d) => {
        const on = selected.size === 0 || selected.has(d.code);
        return (
          <button
            key={d.code}
            type="button"
            className={`pbi-barrow ${selected.has(d.code) ? "sel" : ""}`}
            style={{ opacity: on ? 1 : 0.35 }}
            onClick={() => onToggle(d.code)}
            onMouseMove={(e) => {
              const b = ref.current!.getBoundingClientRect();
              setTip({
                x: Math.min(Math.max(e.clientX - b.left, 100), b.width - 100),
                y: e.clientY - b.top + 4,
                title: `${d.code} · ${d.name}`,
                rows: [
                  ["YTD actual", n0(d.ytdActual), C_ACTUAL],
                  ["Full-year budget", n0(d.fyBudget)],
                  ["Utilization", pct(d.util)],
                  ["Status", d.status],
                ],
              });
            }}
            aria-pressed={selected.has(d.code)}
            title={`Click to filter the report to ${d.code}`}
          >
            <span className="lbl">{d.code}</span>
            <span className="trk">
              <span className="fill" style={{ width: `${(Math.max(0, d.ytdActual) / max) * 100}%`, background: d.util !== null && d.util > 1 ? "#dc3c3d" : C_ACTUAL }} />
              {d.fyBudget > 0 && <span className="mark" style={{ left: `${(d.fyBudget / max) * 100}%` }} />}
            </span>
            <span className="val">{short(d.ytdActual)}</span>
          </button>
        );
      })}
      <Tooltip tip={tip} />
    </div>
  );
}

/* ---------------------------------------------------------------- donut */

export function Donut({
  data,
  center,
  centerSub,
  onPick,
  active,
}: {
  data: { label: string; value: number; color: string; icon?: string }[];
  center: string;
  centerSub: string;
  onPick?: (label: string) => void;
  active?: string;
}) {
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0);
  const R = 70, r = 46, cx = 80, cy = 80;
  let a0 = -Math.PI / 2;
  const arcs = data
    .filter((d) => d.value > 0)
    .map((d) => {
      const a1 = a0 + (d.value / total) * Math.PI * 2;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rad: number, ang: number) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
      const gap = 0.012;
      const s = a0 + gap, e = Math.max(s, a1 - gap);
      const path =
        data.filter((x) => x.value > 0).length === 1
          ? `M${cx - R},${cy} A${R},${R} 0 1 1 ${cx + R},${cy} A${R},${R} 0 1 1 ${cx - R},${cy} M${cx - r},${cy} A${r},${r} 0 1 0 ${cx + r},${cy} A${r},${r} 0 1 0 ${cx - r},${cy} Z`
          : `M${p(R, s)} A${R},${R} 0 ${large} 1 ${p(R, e)} L${p(r, e)} A${r},${r} 0 ${large} 0 ${p(r, s)} Z`;
      a0 = a1;
      return { ...d, path };
    });
  return (
    <div className="pbi-donut">
      <svg width={160} height={160} role="img" aria-label={centerSub}>
        {arcs.map((a) => (
          <path
            key={a.label}
            d={a.path}
            fill={a.color}
            fillRule="evenodd"
            opacity={!active || active === a.label ? 1 : 0.35}
            style={{ cursor: onPick ? "pointer" : "default" }}
            onClick={() => onPick?.(a.label)}
          >
            <title>{`${a.label}: ${a.value.toLocaleString("en-MY", { maximumFractionDigits: 0 })} (${pct(a.value / total, 1)})`}</title>
          </path>
        ))}
        <text x={cx} y={cy - 2} textAnchor="middle" className="pbi-donut-c">{center}</text>
        <text x={cx} y={cy + 16} textAnchor="middle" className="pbi-tick">{centerSub}</text>
      </svg>
      <ul>
        {data.map((d) => (
          <li key={d.label}>
            <button type="button" onClick={() => onPick?.(d.label)} className={active === d.label ? "on" : ""} disabled={!onPick}>
              <i style={{ background: d.color }} />
              <span className="dl">
                {d.icon && <span aria-hidden="true" style={{ color: d.color }}>{d.icon} </span>}
                {d.label}
              </span>
              <b>{d.value > 999 ? short(d.value) : d.value}</b>
              <em>{total ? pct(d.value / total) : ""}</em>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- matrix */

type SortKey = "code" | "fyBudget" | "ytdPlan" | "ytdActual" | "balance" | "util" | "status";

function Matrix({ rows, year, selected, onToggle }: { rows: Row[]; year: number; selected: Set<string>; onToggle: (c: string) => void }) {
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "ytdActual", dir: -1 });
  const sorted = [...rows].sort((a, b) => {
    const va = a[sort.k] ?? -Infinity;
    const vb = b[sort.k] ?? -Infinity;
    return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
  });
  const t = rows.reduce(
    (s, r) => ({ fy: s.fy + r.fyBudget, plan: s.plan + r.ytdPlan, act: s.act + r.ytdActual }),
    { fy: 0, plan: 0, act: 0 },
  );
  const H = ({ k, children, num }: { k: SortKey; children: React.ReactNode; num?: boolean }) => (
    <th className={num ? "num" : ""}>
      <button type="button" onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : num ? -1 : 1 }))}>
        {children}
        {sort.k === k ? (sort.dir === 1 ? " ▲" : " ▼") : ""}
      </button>
    </th>
  );
  return (
    <div className="pbi-matrix">
      <table>
        <thead>
          <tr>
            <H k="code">Code</H>
            <th>Name</th>
            <th>Engineer</th>
            <H k="fyBudget" num>Budget</H>
            <H k="ytdPlan" num>YTD plan</H>
            <H k="ytdActual" num>YTD actual</H>
            <H k="balance" num>Balance</H>
            <H k="util" num>Utilization</H>
            <H k="status">Status</H>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id} className={selected.has(r.code) ? "sel" : selected.size ? "dim" : ""} onClick={() => onToggle(r.code)}>
              <td className="code"><Link href={`/rides/${r.code}?year=${year}`} onClick={(e) => e.stopPropagation()}>{r.code}</Link></td>
              <td>{rideShort(r.name)}</td>
              <td className="eng">{r.engineer}</td>
              <td className="num">{n0(r.fyBudget)}</td>
              <td className="num">{n0(r.ytdPlan)}</td>
              <td className="num">{n0(r.ytdActual)}</td>
              <td className={`num ${r.balance < 0 ? "neg" : ""}`}>{n0(r.balance)}</td>
              <td className="num util">
                {r.util !== null && (
                  <span className="databar">
                    <span style={{ width: `${Math.min(100, r.util * 100)}%`, background: r.util > 1 ? "#f3b5b5" : "#b6d5f8" }} />
                  </span>
                )}
                <span className="uv">{pct(r.util)}</span>
              </td>
              <td>
                {STATUS_ICON[r.status] ? (
                  <span className="st"><i style={{ color: STATUS_COLOR[r.status] }}>{STATUS_ICON[r.status]}</i>{r.status}</span>
                ) : (
                  <span className="muted">–</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>Total ({rows.length})</td>
            <td className="num">{n0(t.fy)}</td>
            <td className="num">{n0(t.plan)}</td>
            <td className="num">{n0(t.act)}</td>
            <td className={`num ${t.fy - t.act < 0 ? "neg" : ""}`}>{n0(t.fy - t.act)}</td>
            <td className="num">{t.fy ? pct(t.act / t.fy) : ""}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------ dashboard */

export default function PowerDashboard({
  lines,
  year,
  years,
  rptDefault,
  budgetStatus,
  notice = "",
}: {
  notice?: string;
  lines: DashLine[];
  year: number;
  years: number[];
  rptDefault: number;
  budgetStatus: string;
}) {
  const [rpt, setRpt] = useState(rptDefault);
  const [section, setSection] = useState<"all" | "ride" | "r494">("ride");
  const [engineer, setEngineer] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => {
    // Desktop: pane open by default (as in Power BI). Phone/tablet: closed, opened with the Filters button.
    if (!window.matchMedia("(max-width: 1100px)").matches) setFiltersOpen(true);
  }, []);

  const engineers = useMemo(() => [...new Set(lines.map((l) => l.engineer).filter(Boolean))].sort(), [lines]);
  const all: Row[] = useMemo(() => lines.map((l) => ({ ...l, ...derive(l.budget, l.actual, rpt) })), [lines, rpt]);
  const byEngineer = all.filter((r) => !engineer || r.engineer === engineer);
  const bySection = byEngineer.filter((r) => section === "all" || r.section === section);
  const visible = bySection.filter((r) => !status || r.status === status);
  const focus = selected.size ? visible.filter((r) => selected.has(r.code)) : visible;

  const toggle = (code: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });
  const clearAll = () => {
    setSelected(new Set());
    setStatus("");
    setEngineer("");
    setSection("ride");
    setRpt(rptDefault);
  };

  const monthBudget = MONTHS.map((_, i) => focus.reduce((s, r) => s + r.budget[i], 0));
  const monthActual = MONTHS.map((_, i) => (focus.some((r) => r.actual[i] !== null) ? focus.reduce((s, r) => s + (r.actual[i] ?? 0), 0) : null));
  const k = focus.reduce(
    (s, r) => ({ fy: s.fy + r.fyBudget, plan: s.plan + r.ytdPlan, act: s.act + r.ytdActual }),
    { fy: 0, plan: 0, act: 0 },
  );
  const elapsed = rpt / 12;
  const util = k.fy ? k.act / k.fy : null;
  const vsPlan = k.plan ? (k.act - k.plan) / k.plan : null;

  const statusCounts = (["Over budget", "Above plan", "On track", "No budget"] as Status[]).map((s) => ({
    label: s as string,
    value: bySection.filter((r) => r.status === s && (selected.size === 0 || selected.has(r.code))).length,
    color: STATUS_COLOR[s],
    icon: STATUS_ICON[s],
  }));
  const mixRides = byEngineer.filter((r) => r.section === "ride").reduce((s, r) => s + r.ytdActual, 0);
  const mix494 = byEngineer.filter((r) => r.section === "r494").reduce((s, r) => s + r.ytdActual, 0);

  const filters: string[] = [];
  if (section !== "ride") filters.push(section === "all" ? "Rides + R&M 494" : "R&M 494 only");
  if (engineer) filters.push(engineer);
  if (status) filters.push(status);
  if (selected.size) filters.push([...selected].join(", "));
  if (rpt !== rptDefault) filters.push(`YTD to ${MONTHS[rpt - 1]}`);

  return (
    <div className="pbi">
      <div className={`pbi-report ${filtersOpen ? "filters-open" : ""}`}>
        <div className="pbi-canvas">
          <div className="pbi-titlebar">
            <div>
              <h1 className="pbi-title">R&amp;M Overview</h1>
              <p className="pbi-subtitle">
                GSW Technical · cost centre 494 · FY{year} · YTD through {MONTHS[rpt - 1]} {year} · budget {budgetStatus === "approved" ? "approved" : "draft"}
              </p>
            </div>
            <div className="pbi-yeartabs">
              {years.map((y) => (
                <Link key={y} href={`/?year=${y}`} className={y === year ? "on" : ""}>FY{y}</Link>
              ))}
            </div>
          </div>
          {notice && <div className="alert ok" style={{ margin: 0 }}>{notice}</div>}
          <div className="pbi-chips">
            {filters.length ? (
              <>
                {filters.map((f) => <span key={f} className="pbi-chipf">{f}</span>)}
                <button type="button" onClick={clearAll}>Clear all ✕</button>
              </>
            ) : (
              <span className="muted">Click a ride bar, a table row or a status slice to filter the whole page.</span>
            )}
            <button type="button" className="pbi-filters-toggle" onClick={() => setFiltersOpen((o) => !o)}>
              {filtersOpen ? "Hide filters" : "Filters"}
            </button>
          </div>
      <div className="pbi-cards">
        <div className="pbi-card">
          <span>Full-year budget</span>
          <b>{short(k.fy)}</b>
          <em>RM {n0(k.fy)}</em>
        </div>
        <div className="pbi-card">
          <span>YTD plan</span>
          <b>{short(k.plan)}</b>
          <em>Phased budget to {MONTHS[rpt - 1]}</em>
        </div>
        <div className="pbi-card accent">
          <span>YTD actual</span>
          <b>{short(k.act)}</b>
          <em className={vsPlan !== null && vsPlan > 0 ? "bad" : "good"}>
            {vsPlan === null ? "" : `${vsPlan > 0 ? "▲" : "▼"} ${pct(Math.abs(vsPlan), 1)} ${vsPlan > 0 ? "above" : "below"} plan`}
          </em>
        </div>
        <div className="pbi-card">
          <span>YTD balance</span>
          <b className={k.fy - k.act < 0 ? "bad" : ""}>{short(k.fy - k.act)}</b>
          <em>Budget − YTD actual</em>
        </div>
        <div className="pbi-card">
          <span>Utilization vs year elapsed</span>
          <b>{pct(util)}</b>
          <div className="pbi-bullet" title={`${pct(util)} used · ${pct(elapsed)} of year elapsed`}>
            <span className="fill" style={{ width: `${Math.min(100, (util ?? 0) * 100)}%`, background: util !== null && util > elapsed ? "#f47230" : C_ACTUAL }} />
            <span className="mark" style={{ left: `${elapsed * 100}%` }} />
          </div>
          <em>{pct(elapsed)} of year elapsed</em>
        </div>
      </div>

      <div className="pbi-grid g-2">
        <Visual title="Monthly budget vs actual (RM)" sub="Click a month to set the reporting month">
          <ColumnChart budget={monthBudget} actual={monthActual} rpt={rpt} onPick={setRpt} />
        </Visual>
        <Visual title="Cumulative budget vs actual (RM)" sub="Gap between the lines = YTD headroom">
          <CumulativeChart budget={monthBudget} actual={monthActual} rpt={rpt} />
        </Visual>
      </div>

      <div className="pbi-grid g-3">
        <Visual title="YTD actual by ride / line (RM)" sub="Black tick = full-year budget · red = over budget · click to filter" className="tall">
          <RideBars rows={visible} selected={selected} onToggle={toggle} />
        </Visual>
        <Visual title="Status" sub="Count by status · click to filter">
          <Donut
            data={statusCounts}
            center={String(statusCounts.reduce((s, d) => s + d.value, 0))}
            centerSub={section === "r494" ? "lines" : "rides"}
            active={status || undefined}
            onPick={(l) => setStatus((s) => (s === l ? "" : l))}
          />
        </Visual>
        <Visual title="YTD spend mix" sub="Rides vs R&M 494 items · click to switch section">
          <Donut
            data={[
              { label: "Rides", value: mixRides, color: C_ACTUAL },
              { label: "R&M 494", value: mix494, color: C_R494 },
            ]}
            center={short(mixRides + mix494)}
            centerSub="RM YTD"
            active={section === "ride" ? "Rides" : section === "r494" ? "R&M 494" : undefined}
            onPick={(l) => { setSection(l === "Rides" ? "ride" : "r494"); setSelected(new Set()); }}
          />
        </Visual>
      </div>

      <Visual title="Budget vs YTD actual — detail" sub="Click a row to filter · click a code to open the ride · click a header to sort">
        <Matrix rows={visible} year={year} selected={selected} onToggle={toggle} />
      </Visual>
        </div>
        <aside className="pbi-filters" aria-label="Filters">
          <button type="button" className="pbi-filters-tab" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
            <span>{filtersOpen ? "›" : "‹"}</span>
            <b>Filters</b>
          </button>
          {filtersOpen && (
            <div className="pbi-filters-body">
              <div className="pbi-filters-h">
                <b>Filters on this page</b>
                <button type="button" className="link" onClick={clearAll}>Reset</button>
              </div>
        <label className="pbi-fcard">
          <span>Reporting month</span>
          <select value={rpt} onChange={(e) => setRpt(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m} {year}</option>)}
          </select>
        </label>
        <div className="pbi-fcard">
          <span>Section</span>
          <div className="pbi-seg">
            {([["ride", "Rides"], ["r494", "R&M 494"], ["all", "All"]] as const).map(([v, l]) => (
              <button key={v} type="button" className={section === v ? "on" : ""} onClick={() => { setSection(v); setSelected(new Set()); }}>{l}</button>
            ))}
          </div>
        </div>
        <label className="pbi-fcard">
          <span>Engineer in charge</span>
          <select value={engineer} onChange={(e) => { setEngineer(e.target.value); setSelected(new Set()); }}>
            <option value="">All</option>
            {engineers.map((e) => <option key={e}>{e}</option>)}
          </select>
        </label>
        <label className="pbi-fcard">
          <span>Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            {["Over budget", "Above plan", "On track", "No budget"].map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
