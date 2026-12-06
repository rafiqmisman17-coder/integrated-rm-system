import { requireAuth } from "@/lib/auth";
import { importEntries } from "@/app/actions";
import ActionForm from "@/components/ActionForm";

export default async function ImportPage() {
  await requireAuth();
  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Import from Excel</h1>
          <div className="sub">Copy the rows in Excel (including the header row) and paste them below. CSV works too.</div>
        </div>
      </div>

      <div className="card">
        <h2>Columns it recognises</h2>
        <p className="muted small">
          Required: <b>Date</b> and <b>Amount</b>. Optional: <b>Ride</b>, <b>Category</b>, <b>Description</b>, <b>Vendor</b>, <b>PO No</b>,{" "}
          <b>Invoice No</b>, <b>Status</b>, <b>Remarks</b>. Column order doesn&apos;t matter; other columns are ignored.
          Dates like 05/03/2026 are read day-first. Rows without a status are imported as Paid.
          Common alternatives also work (Supplier, Cost (RM), Item, Particulars…).
        </p>
        <p className="muted small" style={{ margin: 0 }}>
          Tip: a file exported from <b>Cost entries → Export CSV</b> can be pasted straight back in.
        </p>
      </div>

      <ActionForm action={importEntries} className="card">
        <label className="f">Paste here
          <textarea name="data" rows={14} required placeholder={"Date\tRide\tCategory\tDescription\tVendor\tPO No\tAmount\n05/01/2026\tDrop Tower\tSpare Parts\tBrake fin set\tABC Sdn Bhd\tPO2601001\t4,250.00"} style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12.5 }} />
        </label>
        <label className="row small" style={{ marginTop: 10, gap: 6 }}>
          <input type="checkbox" name="create_rides" defaultChecked /> Create missing rides automatically
        </label>
        <div className="row" style={{ marginTop: 14 }}>
          <button type="submit" name="mode" value="check">Check only</button>
          <button className="primary" type="submit" name="mode" value="import">Import</button>
          <span className="small muted">Nothing is saved if any row has a problem.</span>
        </div>
      </ActionForm>
    </div>
  );
}
