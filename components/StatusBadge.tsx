const MAP: Record<string, string> = {
  Paid: "b-good",
  Invoiced: "b-info",
  "PO Issued": "b-warn",
  Pending: "b-neutral",
};

export default function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${MAP[status] ?? "b-neutral"}`}>{status}</span>;
}
