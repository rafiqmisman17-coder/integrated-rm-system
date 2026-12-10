import { requireAuth } from "@/lib/auth";
import { getAnalysisData, listYears, reportMonthFor } from "@/lib/data";
import { currentYear } from "@/lib/format";
import VarianceAnalysis from "@/components/pbi/VarianceAnalysis";

export default async function AnalysisPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || (years.includes(currentYear()) ? currentYear() : years[0]);
  const [rpt, data] = await Promise.all([reportMonthFor(year), getAnalysisData(year)]);
  return (
    <div className="pbi pbi-page">
      <VarianceAnalysis
        year={year}
        years={years}
        rptDefault={Math.min(12, Math.max(1, Number(sp.month) || rpt))}
        hasLY={data.hasLY}
        lines={data.lines}
        items={data.items}
        comments={data.comments}
        notes={data.notes}
      />
    </div>
  );
}
