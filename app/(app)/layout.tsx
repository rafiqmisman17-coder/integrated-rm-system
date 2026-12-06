import { requireAuth } from "@/lib/auth";
import { ORG_NAME } from "@/lib/constants";
import { logout } from "../actions";
import Nav from "@/components/Nav";
import { hasDatabaseUrl } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <b>Integrated R&amp;M</b>
          <span>{ORG_NAME}</span>
        </div>
        <Nav />
        <div className="spacer" />
        <form action={logout}>
          <button type="submit">Sign out</button>
        </form>
      </aside>
      <main className="main">
        {hasDatabaseUrl() ? (
          children
        ) : (
          <div className="card">
            <h1 style={{ marginBottom: 8 }}>Database not connected</h1>
            <p className="muted">
              Add a Postgres database in Vercel (Storage → Create → Neon) and connect it to this project. That creates the{" "}
              <b>DATABASE_URL</b> variable. Then redeploy. Tables are created automatically on first load.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
