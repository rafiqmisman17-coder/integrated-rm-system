import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { getFiscalYear, getLines, listYears, reportMonthFor } from "@/lib/data";
import { currentYear } from "@/lib/format";
import PowerDashboard from "@/components/pbi/PowerDashboard";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || (years.includes(currentYear()) ? currentYear() : years[0]);
  const [rpt, fy] = await Promise.all([reportMonthFor(year), getFiscalYear(year)]);
  const lines = await getLines(year, rpt);

  if (!lines.length)
    return (
      <div className="stack">
        <div className="pagehead"><h1>R&amp;M Budget Tracker</h1></div>
        <div className="card">
          <h2>No data yet</h2>
          <p className="muted">Start by uploading your Excel tracker. It loads the rides, budgets, work scope, monthly actuals and commentary for that year.</p>
          <Link href="/upload" className="btn primary">Upload Excel workbook</Link>
        </div>
      </div>
    );

  return (
    <>
      <PowerDashboard
        notice={sp.imported ? "Workbook imported. Check a few numbers against your Excel before relying on it." : ""}
        year={year}
        years={years}
        rptDefault={rpt}
        budgetStatus={fy?.budget_status ?? "draft"}
        lines={lines.map((l) => ({
          id: l.id, code: l.code, name: l.name, section: l.section, engineer: l.engineer, remarks: l.remarks, budget: l.budget, actual: l.actual,
        }))}
      />
    </>
  );
}

