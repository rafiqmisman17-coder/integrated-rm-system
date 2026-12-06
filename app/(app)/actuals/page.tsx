import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { getLines, listYears, reportMonthFor, totals, type LineRow } from "@/lib/data";
import { saveActuals } from "@/app/actions";
import { MONTHS } from "@/lib/constants";
import { currentYear, inputVal, n0 } from "@/lib/format";
import ActionForm from "@/components/ActionForm";
import PasteGrid from "@/components/PasteGrid";
import YearNav from "@/components/YearNav";

export default async function ActualsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || currentYear();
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
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Monthly actuals {year}</h1>
          <div className="sub">The yellow cells from your Dashboard sheet. Paste a block copied from Excel into any cell and it fills across and down.</div>
        </div>
        <YearNav years={years} year={year} base="/actuals" />
      </div>

      {!lines.length ? (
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
    </div>
  );
}
