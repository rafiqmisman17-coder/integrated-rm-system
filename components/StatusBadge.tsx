const MAP: Record<string, [string, string]> = {
  "Over budget": ["b-bad", "▲"],
  "Above plan": ["b-warn", "●"],
  "On track": ["b-good", "✓"],
  "No budget": ["b-neutral", "!"],
};

export default function StatusBadge({ status }: { status: string }) {
  const m = MAP[status];
  if (!m) return <span className="muted">{status}</span>;
  return (
    <span className={`badge ${m[0]}`}>
      <span aria-hidden="true">{m[1]}</span> {status}
    </span>
  );
}
