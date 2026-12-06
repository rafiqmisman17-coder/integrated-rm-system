"use client";

import { useEffect, useRef, useState } from "react";
import { MONTHS } from "@/lib/constants";
import { rm0, rmShort, pct } from "@/lib/format";

/** Monthly actual spend (bars) with the monthly budget drawn as a tick over each bar. One axis, RM. */
export default function MonthlyChart({ actual, budget }: { actual: number[]; budget: number[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const h = 260;
  const pad = { l: w < 480 ? 60 : 64, r: 8, t: 12, b: 26 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const max = Math.max(1, ...actual, ...budget);
  const step = niceStep(max / 4);
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  const band = iw / 12;
  const bw = Math.min(34, band * 0.56);
  const ticks: number[] = [];
  for (let v = 0; v <= top + 1e-6; v += step) ticks.push(v);
  const hasBudget = budget.some((b) => b > 0);

  return (
    <div ref={ref} className="chart" onMouseLeave={() => setHover(null)}>
      <div className="legend" style={{ marginBottom: 8 }}>
        <span><i style={{ width: 10, height: 10, background: "var(--series-1)", borderRadius: 2 }} />Actual spend</span>
        {hasBudget && <span><i style={{ width: 14, height: 0, borderTop: "2px solid var(--ink)" }} />Monthly budget</span>}
      </div>
      <svg width={w} height={h} role="img" aria-label="Monthly R&M spend against budget">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#c2c2c2" : "#e7e7e7"} strokeWidth={1} />
            <text className="tick" x={pad.l - 8} y={y(t) + 4} textAnchor="end">{rmShort(t)}</text>
          </g>
        ))}
        {MONTHS.map((m, i) => {
          const cx = pad.l + band * i + band / 2;
          const a = actual[i];
          const b = budget[i];
          const over = b > 0 && a > b;
          const bh = Math.max(0, y(0) - y(a));
          return (
            <g key={m} onMouseEnter={() => setHover(i)} style={{ cursor: "default" }}>
              <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill={hover === i ? "rgba(37,125,224,.06)" : "transparent"} />
              {a > 0 && (
                <path
                  d={roundedTop(cx - bw / 2, y(a), bw, bh, Math.min(4, bh))}
                  fill="var(--series-1)"
                  opacity={hover === null || hover === i ? 1 : 0.45}
                />
              )}
              {b > 0 && (
                <line x1={cx - bw / 2 - 5} x2={cx + bw / 2 + 5} y1={y(b)} y2={y(b)} stroke="var(--ink)" strokeWidth={2} strokeLinecap="round" />
              )}
              {over && <circle cx={cx} cy={y(a) - 8} r={3} fill="var(--bad)" />}
              <text className="tick" x={cx} y={h - 8} textAnchor="middle">{band < 36 ? m[0] : m}</text>
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="tip" style={{ left: Math.min(Math.max(pad.l + band * hover + band / 2, 90), w - 90), top: y(Math.max(actual[hover], budget[hover])) }}>
          <b>{MONTHS[hover]}</b>
          <div className="r"><span>Actual</span><span>{rm0(actual[hover])}</span></div>
          {budget[hover] > 0 && (
            <>
              <div className="r"><span>Budget</span><span>{rm0(budget[hover])}</span></div>
              <div className="r">
                <span>{actual[hover] > budget[hover] ? "Over budget" : "Under budget"}</span>
                <span style={{ color: actual[hover] > budget[hover] ? "var(--bad)" : "var(--good)" }}>
                  {rm0(Math.abs(actual[hover] - budget[hover]))} ({pct(actual[hover] / budget[hover])} used)
                </span>
              </div>
            </>
          )}
        </div>
      )}
      <p className="small muted" style={{ marginTop: 6 }}>
        Red dot = month over budget. Hover a month for exact figures.
      </p>
    </div>
  );
}

function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  const n = raw / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}
