import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { getCostCentres, getLines, getRevenue, listYears, reportMonthFor, REVENUE_METRICS, totals } from "@/lib/data";
import { saveBreakdown } from "@/app/actions";
import { MONTHS } from "@/lib/constants";
import { currentYear, inputVal, n0, pct } from "@/lib/format";
import ActionForm from "@/components/ActionForm";
import PasteGrid from "@/components/PasteGrid";
import YearNav from "@/components/YearNav";

const ytd = (a: (number | null)[], rpt: number) => a.slice(0, rpt).reduce<number>((s, v) => s + (v ?? 0), 0);
const full = (a: (number | null)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);
const ratio = (a: number, b: number) => (b ? pct(a / b, 1) : "");

export default async function BreakdownPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || currentYear();
  const rpt = await reportMonthFor(year);
  const [lines, rev, ccs] = await Promise.all([getLines(year, rpt), getRevenue(year), getCostCentres(year)]);
  const rides = lines.filter((l) => l.section === "ride");
  const t494 = totals(lines, rpt);
  const tRides = totals(rides, rpt);
  const a494: (number | null)[] = t494.actual.map((v, i) => (t494.hasActual[i] ? v : null));
  const aRides: (number | null)[] = tRides.actual.map((v, i) => (tRides.hasActual[i] ? v : null));
  const ccVals = ccs.map((c) => (c.linked494 ? a494 : c.values));
  const gsw: (number | null)[] = MONTHS.map((_, i) => {
    const vs = ccVals.map((v) => v[i]);
    return vs.some((v) => v !== null) ? vs.reduce<number>((s, v) => s + (v ?? 0), 0) : null;
  });
  const k = (a: (number | null)[]) => a.map((v) => (v === null ? null : v / 1000));
  let r = 0;

  const RatioRow = ({ label, num, den }: { label: string; num: (number | null)[]; den: (number | null)[] }) => (
    <tr>
      <td className="sticky small">{label}</td>
      <td className="num">{ratio(ytd(num, rpt), ytd(den, rpt))}</td>
      {MONTHS.map((_, i) => <td key={i} className="num">{num[i] !== null && den[i] ? pct((num[i] as number) / (den[i] as number), 1) : ""}</td>)}
    </tr>
  );

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Cost breakdown {year}</h1>
          <div className="sub">Revenue, R&amp;M by cost centre and R&amp;M as a share of revenue · YTD through {MONTHS[rpt - 1]}</div>
        </div>
        <YearNav years={years} year={year} base="/breakdown" />
      </div>

      <ActionForm action={saveBreakdown.bind(null, year)} key={year}>
        <PasteGrid>
          <div className="card" style={{ padding: 0, marginBottom: 16 }}>
            <div className="cardhead" style={{ padding: "16px 18px 0" }}><h2>A · Revenue (RM&apos;000)</h2><span className="small muted">As in the finance report. PP = budget.</span></div>
            <div style={{ overflowX: "auto" }}>
              <table className="dense keyin">
                <thead><tr><th className="sticky"></th><th className="num">YTD</th>{MONTHS.map((m) => <th key={m} className="num">{m}</th>)}</tr></thead>
                <tbody>
                  {REVENUE_METRICS.map(([key, label]) => {
                    const rr = r++;
                    return (
                      <tr key={key}>
                        <td className="sticky">{label}</td>
                        <td className="num"><b>{n0(ytd(rev[key], rpt))}</b></td>
                        {MONTHS.map((m, i) => (
                          <td key={m}><input className={`grid-input ${rev[key][i] === null ? "blank" : ""}`} type="text" inputMode="decimal" name={`rv_${key}_${i + 1}`} defaultValue={inputVal(rev[key][i])} data-r={rr} data-c={i} aria-label={`${label} ${m}`} /></td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr className="subtotal">
                    <td className="sticky">Actual vs PP — Overall</td>
                    <td className="num">{ytd(rev.overall_pp, rpt) ? pct((ytd(rev.overall_actual, rpt) - ytd(rev.overall_pp, rpt)) / ytd(rev.overall_pp, rpt), 1) : ""}</td>
                    {MONTHS.map((_, i) => <td key={i} className="num">{rev.overall_pp[i] && rev.overall_actual[i] !== null ? pct(((rev.overall_actual[i] as number) - (rev.overall_pp[i] as number)) / (rev.overall_pp[i] as number), 1) : ""}</td>)}
                  </tr>
                  <tr>
                    <td className="sticky">Actual vs PP — GSW R&amp;A</td>
                    <td className="num">{ytd(rev.gswra_pp, rpt) ? pct((ytd(rev.gswra_actual, rpt) - ytd(rev.gswra_pp, rpt)) / ytd(rev.gswra_pp, rpt), 1) : ""}</td>
                    {MONTHS.map((_, i) => <td key={i} className="num">{rev.gswra_pp[i] && rev.gswra_actual[i] !== null ? pct(((rev.gswra_actual[i] as number) - (rev.gswra_pp[i] as number)) / (rev.gswra_pp[i] as number), 1) : ""}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="card" style={{ padding: 0 }}>
            <div className="cardhead" style={{ padding: "16px 18px 0" }}><h2>B · R&amp;M cost by cost centre (RM)</h2><span className="small muted">494 is linked to this tracker</span></div>
            <div style={{ overflowX: "auto" }}>
              <table className="dense keyin">
                <thead><tr><th className="sticky">Cost centre</th><th className="num">YTD</th><th className="num">% of YTD</th>{MONTHS.map((m) => <th key={m} className="num">{m}</th>)}</tr></thead>
                <tbody>
                  {ccs.map((c, ci) => {
                    const vals = ccVals[ci];
                    const rr = c.linked494 ? -1 : r++;
                    return (
                      <tr key={c.code}>
                        <td className="sticky" style={{ minWidth: 220 }}>{c.name}{c.linked494 && <span className="small muted"> (linked)</span>}</td>
                        <td className="num"><b>{n0(ytd(vals, rpt))}</b></td>
                        <td className="num">{ratio(ytd(vals, rpt), ytd(gsw, rpt))}</td>
                        {MONTHS.map((m, i) =>
                          c.linked494 ? (
                            <td key={m} className="num">{n0(vals[i])}</td>
                          ) : (
                            <td key={m}><input className={`grid-input ${vals[i] === null ? "blank" : ""}`} type="text" inputMode="decimal" name={`cc_${c.code}_${i + 1}`} defaultValue={inputVal(vals[i])} data-r={rr} data-c={i} aria-label={`${c.name} ${m}`} /></td>
                          ),
                        )}
                      </tr>
                    );
                  })}
                  {!ccs.length && <tr><td colSpan={15} className="empty">Cost centres come from your workbook upload.</td></tr>}
                  <tr className="grand">
                    <td className="sticky">GSW R&amp;M expenses (total)</td>
                    <td className="num">{n0(ytd(gsw, rpt))}</td><td className="num">{ytd(gsw, rpt) ? "100%" : ""}</td>
                    {gsw.map((v, i) => <td key={i} className="num">{n0(v)}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </PasteGrid>
        <div className="savebar"><button className="primary" type="submit">Save revenue &amp; cost centres</button></div>
      </ActionForm>

      <div className="card" style={{ padding: 0 }}>
        <div className="cardhead" style={{ padding: "16px 18px 0" }}><h2>C · R&amp;M against revenue</h2></div>
        <div style={{ overflowX: "auto" }}>
          <table className="dense">
            <thead><tr><th className="sticky"></th><th className="num">YTD</th>{MONTHS.map((m) => <th key={m} className="num">{m}</th>)}</tr></thead>
            <tbody>
              <tr className="subtotal"><td className="sticky">GSW R&amp;M expenses (RM&apos;000)</td><td className="num">{n0(ytd(gsw, rpt) / 1000)}</td>{k(gsw).map((v, i) => <td key={i} className="num">{n0(v)}</td>)}</tr>
              <RatioRow label="% of GSW R&A revenue — PP" num={k(gsw)} den={rev.gswra_pp} />
              <RatioRow label="% of GSW R&A revenue — Actual" num={k(gsw)} den={rev.gswra_actual} />
              <tr className="subtotal"><td className="sticky">GOTP Technical 494 (RM&apos;000)</td><td className="num">{n0(ytd(a494, rpt) / 1000)}</td>{k(a494).map((v, i) => <td key={i} className="num">{n0(v)}</td>)}</tr>
              <RatioRow label="% of GSW R&A revenue — PP" num={k(a494)} den={rev.gswra_pp} />
              <RatioRow label="% of GSW R&A revenue — Actual" num={k(a494)} den={rev.gswra_actual} />
              <RatioRow label="494 share of GSW R&M" num={a494} den={gsw} />
              <tr className="subtotal"><td className="sticky">Ride &amp; Attraction (RM&apos;000)</td><td className="num">{n0(ytd(aRides, rpt) / 1000)}</td>{k(aRides).map((v, i) => <td key={i} className="num">{n0(v)}</td>)}</tr>
              <RatioRow label="% of GSW R&A revenue — PP" num={k(aRides)} den={rev.gswra_pp} />
              <RatioRow label="% of GSW R&A revenue — Actual" num={k(aRides)} den={rev.gswra_actual} />
              <RatioRow label="Ride & Attraction share of 494" num={aRides} den={a494} />
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="cardhead" style={{ padding: "16px 18px 0" }}><h2>F · R&amp;M cost vs acquisition cost (CapEx)</h2><Link className="small" href="/settings">Edit CapEx</Link></div>
        <div style={{ overflowX: "auto" }}>
          <table className="dense">
            <thead><tr><th>Ride</th><th className="num">CapEx (RM)</th><th className="num">YTD R&amp;M</th><th className="num">YTD R&amp;M ÷ CapEx</th><th className="num">FY R&amp;M ÷ CapEx</th></tr></thead>
            <tbody>
              {rides.filter((l) => l.capex !== null).map((l) => (
                <tr key={l.id}>
                  <td><Link href={`/rides/${l.code}?year=${year}`}>{l.code}</Link> · {l.name}</td>
                  <td className="num">{n0(l.capex)}</td>
                  <td className="num">{n0(l.ytdActual)}</td>
                  <td className="num">{l.capex ? pct(l.ytdActual / l.capex, 2) : ""}</td>
                  <td className="num">{l.capex ? pct(l.fyActual / l.capex, 2) : ""}</td>
                </tr>
              ))}
              {(() => {
                const withCapex = rides.filter((l) => l.capex);
                const cap = withCapex.reduce((s, l) => s + (l.capex ?? 0), 0);
                const y = withCapex.reduce((s, l) => s + l.ytdActual, 0);
                const f = withCapex.reduce((s, l) => s + l.fyActual, 0);
                return (
                  <tr className="grand"><td>Total (rides with CapEx)</td><td className="num">{n0(cap)}</td><td className="num">{n0(y)}</td><td className="num">{cap ? pct(y / cap, 2) : ""}</td><td className="num">{cap ? pct(f / cap, 2) : ""}</td></tr>
                );
              })()}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
