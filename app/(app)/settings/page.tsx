import { requireAuth } from "@/lib/auth";
import { q } from "@/lib/db";
import { clearDemo, deleteEverything, loadDemo } from "@/app/actions";
import ActionForm from "@/components/ActionForm";

export default async function SettingsPage() {
  await requireAuth();
  const [counts] = await q<{ entries: number; demo: number; rides: number }>(
    `SELECT (SELECT COUNT(*) FROM cost_entries)::int AS entries,
            (SELECT COUNT(*) FROM cost_entries WHERE is_demo)::int AS demo,
            (SELECT COUNT(*) FROM rides)::int AS rides`,
  );
  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      <div className="pagehead">
        <div>
          <h1>Settings</h1>
          <div className="sub">{counts.entries} entries ({counts.demo} demo) · {counts.rides} rides</div>
        </div>
      </div>

      <div className="card">
        <h2>Demo data</h2>
        <p className="muted">
          Loads fictional rides, vendors and two years of entries so you can try the dashboard. Demo rows are tagged and can be removed
          later without touching your own entries.
        </p>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <ActionForm action={loadDemo}><button className="primary" type="submit">Load demo data</button></ActionForm>
          <ActionForm action={clearDemo}><button type="submit">Remove demo data</button></ActionForm>
        </div>
      </div>

      <div className="card">
        <h2>Password</h2>
        <p className="muted" style={{ margin: 0 }}>
          The login password is the <b>APP_PASSWORD</b> environment variable in Vercel. Change it there and redeploy; everyone gets signed out.
        </p>
      </div>

      <div className="card" style={{ borderColor: "#efb8b8" }}>
        <h2 style={{ color: "var(--bad)" }}>Delete all data</h2>
        <p className="muted">Removes every entry, budget and ride. Export a CSV first if you might need it.</p>
        <ActionForm action={deleteEverything}>
          <div className="row" style={{ alignItems: "end" }}>
            <label className="f" style={{ width: 200 }}>Type DELETE to confirm<input type="text" name="confirm" autoComplete="off" /></label>
            <button className="danger" type="submit">Delete everything</button>
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
