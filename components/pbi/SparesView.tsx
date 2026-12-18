import Link from "next/link";
import type { LineRow, SpareItem } from "@/lib/data";
import { n0 } from "@/lib/format";

const rmM = (v: number) => (Math.abs(v) >= 1e6 ? `RM${(v / 1e6).toFixed(2)}m` : `RM${Math.round(v / 1e3)}k`);
const rideName = (n: string) => n.match(/\(([^)]+)\)/)?.[1] ?? n.replace(/^[A-Z]+:\s*/, "");

/** Read-only list of the "General M&E Spare Parts" line from every ride's work scope. */
export default function SparesView({ items, lines, year }: { items: SpareItem[]; lines: LineRow[]; year: number }) {
  if (!items.length)
    return (
      <div className="card">
        No &ldquo;General M&amp;E Spare Parts&rdquo; lines in the {year} work scope. Add them in <Link href={`/budget?year=${year}`}>Budget &amp; work scope</Link>.
      </div>
    );
  const fyOf = new Map(lines.map((l) => [l.id, l.budget.reduce((s, v) => s + v, 0)]));
  const rows = items
    .map((i) => ({ ...i, amt: i.budget ?? 0, fy: fyOf.get(i.line_id) ?? 0 }))
    .sort((a, b) => b.amt - a.amt);
  const total = rows.reduce((s, r) => s + r.amt, 0);
  const rideFy = lines.filter((l) => l.section === "ride").reduce((s, l) => s + l.budget.reduce((a, v) => a + v, 0), 0);
  const max = Math.max(...rows.map((r) => r.amt), 1);
  const top = rows[0];

  return (
    <>
      <div className="pbi-cards c4">
        <div className="pbi-card accent"><span>General M&amp;E spare parts · FY{year}</span><b>{rmM(total)}</b><em>{rows.length} rides · GL {[...new Set(rows.map((r) => r.gl).filter(Boolean))].join(", ") || "–"}</em></div>
        <div className="pbi-card"><span>Share of total ride budget</span><b>{rideFy ? Math.round((total / rideFy) * 100) : 0}%</b><em>of {rmM(rideFy)}</em></div>
        <div className="pbi-card"><span>Largest</span><b>{top.code} {rmM(top.amt)}</b><em>{rideName(top.name)}</em></div>
        <div className="pbi-card"><span>Average per month</span><b>{rmM(total / 12)}</b><em>if spread evenly Jan–Dec</em></div>
      </div>

      <section className="pbi-visual">
        <header>
          <div>
            <h3>General M&amp;E Spare Parts by ride · read only</h3>
            <p>From each ride&apos;s work scope. Biggest first. Click a justification to read it in full. To change a figure, edit the ride in <Link href={`/budget?year=${year}`}>Budget &amp; work scope</Link>.</p>
          </div>
        </header>
        <div className="sp-wrap">
          <table className="sp-table">
            <thead>
              <tr>
                <th>Ride</th>
                <th>Engineer</th>
                <th>Type</th>
                <th>Qty</th>
                <th>Planned</th>
                <th className="num">Budget (RM)</th>
                <th className="num">% of ride budget</th>
                <th>Justification</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, k) => {
                const [first, ...rest] = r.justification.trim().split("\n");
                return (
                  <tr key={`${r.line_id}-${k}`}>
                    <td className="ride">
                      <Link href={`/budget/${r.code}?year=${year}`}><b>{r.code}</b></Link>
                      <small>{rideName(r.name)}</small>
                    </td>
                    <td className="eng">{r.engineer}</td>
                    <td>{r.type}</td>
                    <td>{r.qty}</td>
                    <td>{r.planned_month}</td>
                    <td className="num amt">
                      <b>{r.budget === null ? r.budget_text || "–" : n0(r.amt)}</b>
                      <span className="sp-bar"><i style={{ width: `${(r.amt / max) * 100}%` }} /></span>
                    </td>
                    <td className="num">{r.fy ? `${Math.round((r.amt / r.fy) * 100)}%` : "–"}</td>
                    <td className="just">
                      {rest.filter((x) => x.trim()).length ? (
                        <details>
                          <summary>{first}</summary>
                          <div>{rest.join("\n").trim()}</div>
                        </details>
                      ) : (
                        first || "–"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={5}><b>Total · {rows.length} rides</b></td>
                <td className="num"><b>{n0(total)}</b></td>
                <td className="num">{rideFy ? `${Math.round((total / rideFy) * 100)}%` : ""}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </>
  );
}
