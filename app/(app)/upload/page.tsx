import { requireAuth } from "@/lib/auth";
import UploadWorkbook from "@/components/UploadWorkbook";

export default async function UploadPage() {
  await requireAuth();
  return (
    <div className="stack" style={{ maxWidth: 980 }}>
      <div className="pagehead">
        <div>
          <h1>Upload Excel workbook</h1>
          <div className="sub">Loads a year from your “GSW R&amp;M Tracker” workbook (Dashboard + Rides sheets).</div>
        </div>
      </div>
      <div className="card">
        <h2>What happens</h2>
        <ul className="muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
          <li>The file is read <b>in your browser</b>. Only the extracted numbers and text are sent to your database, not the file itself.</li>
          <li>It reads the financial year and reporting month, each ride&apos;s monthly budget and actuals, engineer, work scope, commentary and remarks, the R&amp;M 494 lines, revenue, other cost centres and CapEx.</li>
          <li>Before you confirm, every total is checked against the totals Excel calculated.</li>
          <li>Importing <b>replaces</b> that year&apos;s data in the system. Other years are not touched.</li>
        </ul>
      </div>
      <UploadWorkbook />
    </div>
  );
}
