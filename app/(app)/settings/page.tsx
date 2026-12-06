import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { q } from "@/lib/db";
import { listYears } from "@/lib/data";
import { deleteYear, saveLine } from "@/app/actions";
import { n0 } from "@/lib/format";
import ActionForm from "@/components/ActionForm";

type L = { id: number; code: string; name: string; section: string; engineer: string; capex: number | null; sort: number; active: boolean };

function LineFields({ l }: { l?: L }) {
  return (
    <div className="formgrid" style={{ gridTemplateColumns: "100px 1.6fr 120px 1.4fr 160px 70px auto" }}>
      <label className="f">Code<input type="text" name="code" defaultValue={l?.code} required maxLength={12} /></label>
      <label className="f">Name<input type="text" name="name" defaultValue={l?.name} required maxLength={120} /></label>
      <label className="f">Section
        <select name="section" defaultValue={l?.section ?? "ride"}><option value="ride">Ride</option><option value="r494">R&amp;M 494</option></select>
      </label>
      <label className="f">Engineer in charge<input type="text" name="engineer" defaultValue={l?.engineer} maxLength={120} /></label>
      <label className="f">CapEx (RM)<input type="text" inputMode="decimal" name="capex" defaultValue={l?.capex ?? ""} /></label>
      <label className="f">Order<input type="number" name="sort" defaultValue={l?.sort ?? 99} /></label>
      <label className="f">Active<input type="checkbox" name="active" defaultChecked={l ? l.active : true} style={{ width: 18, height: 18, marginTop: 8 }} /></label>
    </div>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const lines = await q<L>(`SELECT id, code, name, section, engineer, capex::float8 AS capex, sort, active FROM lines ORDER BY CASE section WHEN 'ride' THEN 0 ELSE 1 END, sort, code`);
  const years = await listYears();
  const editing = lines.find((l) => l.id === Number(sp.edit));

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Settings</h1>
          <div className="sub">Rides and R&amp;M 494 lines, engineers, CapEx, and data clean-up</div>
        </div>
      </div>

      <div className="card">
        <h2>{editing ? `Edit ${editing.code}` : "Add a ride or R&M line"}</h2>
        <ActionForm action={saveLine.bind(null, editing?.id ?? null)} key={editing?.id ?? "new"}>
          <LineFields l={editing} />
          <div className="row" style={{ marginTop: 12 }}>
            <button className="primary" type="submit">{editing ? "Save" : "Add"}</button>
            {editing && <Link className="btn" href="/settings">Cancel</Link>}
          </div>
        </ActionForm>
        <p className="small muted" style={{ marginTop: 10, marginBottom: 0 }}>
          Deactivating hides a line from new years but keeps its history. A ride that hasn&apos;t opened yet can stay active with a zero budget.
        </p>
      </div>

      <div className="tablewrap">
        <table className="dense">
          <thead><tr><th>Code</th><th>Name</th><th>Section</th><th>Engineer in charge</th><th className="num">CapEx (RM)</th><th className="num">Order</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} style={{ opacity: l.active ? 1 : 0.55 }}>
                <td className="code">{l.code}</td>
                <td>{l.name}</td>
                <td>{l.section === "ride" ? "Ride" : "R&M 494"}</td>
                <td>{l.engineer}</td>
                <td className="num">{l.capex === null ? "" : n0(l.capex)}</td>
                <td className="num">{l.sort}</td>
                <td>{l.active ? <span className="badge b-good">Active</span> : <span className="badge b-neutral">Inactive</span>}</td>
                <td><Link href={`/settings?edit=${l.id}`}>Edit</Link></td>
              </tr>
            ))}
            {!lines.length && <tr><td colSpan={8} className="empty">No lines yet. <Link href="/upload">Upload your workbook</Link> to load them.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2>Password</h2>
        <p className="muted" style={{ margin: 0 }}>
          The login password is the <b>APP_PASSWORD</b> environment variable in Vercel. Change it there and redeploy; everyone is signed out.
        </p>
      </div>

      <div className="card" style={{ borderColor: "#efb8b8" }}>
        <h2 style={{ color: "var(--bad)" }}>Delete a year</h2>
        <p className="muted">Removes that year&apos;s budgets, actuals, work scope, commentary, revenue and cost-centre figures. Rides are kept.</p>
        <ActionForm action={deleteYear}>
          <div className="row" style={{ alignItems: "end" }}>
            <label className="f" style={{ width: 120 }}>Year
              <select name="year">{years.map((y) => <option key={y}>{y}</option>)}</select>
            </label>
            <label className="f" style={{ width: 220 }}>Type DELETE and the year<input type="text" name="confirm" placeholder="DELETE 2027" autoComplete="off" /></label>
            <button className="danger" type="submit">Delete year</button>
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
