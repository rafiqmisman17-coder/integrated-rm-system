import { requireAuth } from "@/lib/auth";
import { ORG_NAME } from "@/lib/constants";
import { logout } from "../actions";
import { hasDatabaseUrl, q } from "@/lib/db";
import AppShell, { type NavRide } from "@/components/shell/AppShell";

export const dynamic = "force-dynamic";

async function navRides(): Promise<NavRide[]> {
  if (!hasDatabaseUrl()) return [];
  try {
    return await q<NavRide>(
      `SELECT code, name, section, active FROM lines ORDER BY active DESC, CASE section WHEN 'ride' THEN 0 ELSE 1 END, sort, code`,
    );
  } catch {
    return [];
  }
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireAuth();
  const rides = await navRides();
  return (
    <AppShell rides={rides} orgName={ORG_NAME} logout={logout}>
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
    </AppShell>
  );
}
