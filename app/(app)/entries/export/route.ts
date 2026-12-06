import { isAuthed } from "@/lib/auth";
import { allEntries } from "@/lib/queries";
import { csvCell } from "@/lib/parse";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await isAuthed())) return new Response("Not signed in", { status: 401 });
  const sp = new URL(req.url).searchParams;
  const rows = await allEntries({
    year: sp.get("year") ?? "",
    month: sp.get("month") ?? "",
    ride: sp.get("ride") ?? "",
    category: sp.get("category") ?? "",
    status: sp.get("status") ?? "",
    q: sp.get("q") ?? "",
  });
  const header = ["Date", "Ride", "Category", "Description", "Vendor", "PO No", "Invoice No", "Amount (RM)", "Status", "Remarks"];
  const lines = [header.join(",")];
  for (const e of rows)
    lines.push(
      [e.entry_date, e.ride_name ?? "", e.category, e.description, e.vendor, e.po_number, e.invoice_number, e.amount.toFixed(2), e.status, e.remarks]
        .map(csvCell)
        .join(","),
    );
  const name = `rm-entries${sp.get("year") ? "-" + sp.get("year") : ""}.csv`;
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
