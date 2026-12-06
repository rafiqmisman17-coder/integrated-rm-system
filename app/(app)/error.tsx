"use client";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <h1 style={{ marginBottom: 8 }}>Something went wrong</h1>
      <p className="muted">
        The page couldn&apos;t load. The most common cause is the database: check that <b>DATABASE_URL</b> is set in Vercel and the
        database is running.
      </p>
      {error.digest && <p className="small muted">Error reference: {error.digest} (search for it in Vercel → Logs)</p>}
      <button className="primary" onClick={reset} style={{ marginTop: 8 }}>Try again</button>
    </div>
  );
}
