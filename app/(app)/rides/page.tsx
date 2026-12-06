import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { listRides } from "@/lib/queries";
import { addRide, deleteRide, renameRide, toggleRide } from "@/app/actions";
import { rm0 } from "@/lib/format";
import ActionForm from "@/components/ActionForm";

export default async function RidesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const rides = await listRides();
  const editing = Number(sp.edit) || null;

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Rides &amp; assets</h1>
          <div className="sub">The list used in the Ride / asset dropdown. Deactivate instead of deleting to keep history.</div>
        </div>
      </div>

      <ActionForm action={addRide} className="card">
        <h2>Add a ride or asset</h2>
        <div className="row" style={{ alignItems: "end" }}>
          <label className="f" style={{ flex: "2 1 220px" }}>Name<input type="text" name="name" required maxLength={120} placeholder="e.g. Drop Tower" /></label>
          <label className="f" style={{ flex: "1 1 140px" }}>Zone / area<input type="text" name="zone" maxLength={60} placeholder="optional" /></label>
          <button className="primary" type="submit">Add</button>
        </div>
      </ActionForm>

      <div className="tablewrap">
        {rides.length ? (
          <table>
            <thead><tr><th>Name</th><th>Zone</th><th>Status</th><th className="num">Entries</th><th className="num">Total spend</th><th></th></tr></thead>
            <tbody>
              {rides.map((r) =>
                editing === r.id ? (
                  <tr key={r.id}>
                    <td colSpan={6}>
                      <ActionForm action={renameRide.bind(null, r.id)}>
                        <div className="row" style={{ alignItems: "end" }}>
                          <label className="f" style={{ flex: "2 1 200px" }}>Name<input type="text" name="name" defaultValue={r.name} required /></label>
                          <label className="f" style={{ flex: "1 1 120px" }}>Zone<input type="text" name="zone" defaultValue={r.zone} /></label>
                          <button className="primary" type="submit">Save</button>
                          <Link className="btn" href="/rides">Done</Link>
                        </div>
                      </ActionForm>
                    </td>
                  </tr>
                ) : (
                  <tr key={r.id} style={{ opacity: r.active ? 1 : 0.6 }}>
                    <td><Link href={`/entries?ride=${r.id}`}>{r.name}</Link></td>
                    <td>{r.zone}</td>
                    <td>{r.active ? <span className="badge b-good">Active</span> : <span className="badge b-neutral">Inactive</span>}</td>
                    <td className="num">{r.entries}</td>
                    <td className="num">{rm0(r.spend)}</td>
                    <td>
                      <div className="row" style={{ gap: 12, justifyContent: "flex-end" }}>
                        <Link href={`/rides?edit=${r.id}`}>Rename</Link>
                        <form action={toggleRide.bind(null, r.id)}><button className="link" type="submit">{r.active ? "Deactivate" : "Activate"}</button></form>
                        {r.entries === 0 && (
                          <form action={deleteRide.bind(null, r.id)}><button className="link" type="submit" style={{ color: "var(--bad)" }}>Delete</button></form>
                        )}
                      </div>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        ) : (
          <div className="empty">No rides yet. Add your first one above.</div>
        )}
      </div>
    </div>
  );
}
