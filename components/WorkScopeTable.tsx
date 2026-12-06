import type { WorkItem } from "@/lib/data";
import { n0 } from "@/lib/format";

export default function WorkScopeTable({ items }: { items: WorkItem[] }) {
  if (!items.length) return <div className="empty">No work-scope lines for this year.</div>;
  const total = items.reduce((s, w) => s + (w.budget ?? 0), 0);
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="dense">
        <thead>
          <tr><th>No.</th><th>Description of work</th><th>Type</th><th>Qty</th><th>Planned month</th><th>GL</th><th className="num">Budget (RM)</th><th>Justification</th></tr>
        </thead>
        <tbody>
          {items.map((w) => (
            <tr key={w.id}>
              <td>{w.seq}</td>
              <td style={{ minWidth: 220 }}>{w.description}</td>
              <td>{w.type}</td>
              <td style={{ whiteSpace: "nowrap" }}>{w.qty}</td>
              <td>{w.planned_month}</td>
              <td>{w.gl}</td>
              <td className="num">{w.budget === null ? w.budget_text : n0(w.budget)}</td>
              <td className="small muted" style={{ minWidth: 260, whiteSpace: "pre-line" }}>{w.justification}</td>
            </tr>
          ))}
          <tr className="subtotal"><td colSpan={6}>TOTAL WORK-SCOPE BUDGET</td><td className="num">{n0(total)}</td><td /></tr>
        </tbody>
      </table>
    </div>
  );
}
