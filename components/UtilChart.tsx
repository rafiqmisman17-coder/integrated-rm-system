import Link from "next/link";
import { pct, rm0 } from "@/lib/format";

/** YTD utilization per ride (bar) against % of year elapsed (vertical marker). One axis: %. */
export default function UtilChart({
  rows,
  elapsed,
  year,
}: {
  rows: { code: string; name: string; util: number | null; ytdActual: number; fyBudget: number; status: string }[];
  elapsed: number;
  year: number;
}) {
  const data = rows.filter((r) => r.util !== null) as { code: string; name: string; util: number; ytdActual: number; fyBudget: number; status: string }[];
  if (!data.length) return <div className="empty">No ride budgets for this year yet.</div>;
  const maxU = Math.max(1.0, elapsed, ...data.map((d) => d.util));
  const scale = Math.ceil(maxU * 4) / 4; // round up to next 25%
  const x = (v: number) => `${(Math.min(v, scale) / scale) * 100}%`;
  const ticks = [];
  for (let t = 0; t <= scale + 1e-9; t += scale > 2 ? 0.5 : 0.25) ticks.push(t);
  return (
    <div className="util">
      <div className="legend" style={{ marginBottom: 10 }}>
        <span><i style={{ width: 10, height: 10, background: "var(--series-1)", borderRadius: 2 }} />YTD utilization (actual ÷ full-year budget)</span>
        <span><i style={{ width: 0, height: 12, borderLeft: "2px dashed var(--ink)" }} />{pct(elapsed)} of year elapsed</span>
      </div>
      <div className="util-grid">
        {data.map((d) => (
          <div className="util-row" key={d.code} title={`${d.name}: ${pct(d.util, 1)} used — ${rm0(d.ytdActual)} of ${rm0(d.fyBudget)}`}>
            <Link href={`/rides/${d.code}?year=${year}`} className="util-name">{d.code}</Link>
            <div className="util-track">
              <div className="util-fill" style={{ width: x(d.util), background: d.util > 1 ? "var(--bad)" : "var(--series-1)" }} />
              <div className="util-mark" style={{ left: x(elapsed) }} />
              <div className="util-mark faint" style={{ left: x(1) }} />
            </div>
            <span className="util-val">{pct(d.util)}</span>
          </div>
        ))}
        <div className="util-row axis">
          <span />
          <div className="util-track">
            {ticks.map((t) => (
              <span key={t} className="util-tick" style={{ left: x(t) }}>{pct(t)}</span>
            ))}
          </div>
          <span />
        </div>
      </div>
      <p className="small muted" style={{ marginTop: 8 }}>
        Bars past the dashed line are spending faster than the year is passing. Red = already over the full-year budget. Solid grey line = 100%.
      </p>
    </div>
  );
}
