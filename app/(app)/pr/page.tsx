import { requireAuth } from "@/lib/auth";
import { getLines, getPRLines, getPRStatusMap, listYears, reportMonthFor } from "@/lib/data";
import { currentYear } from "@/lib/format";
import PRForm from "@/components/pbi/PRForm";

export default async function PurchaseRequestPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const years = await listYears();
  const year = Number(sp.year) || (years.includes(currentYear()) ? currentYear() : years[0]);
  const rpt = await reportMonthFor(year);
  const lines = (await getLines(year, rpt)).filter((l) => l.active);
  const rides = lines.map((l) => ({ id: l.id, code: l.code, name: l.name, fyBudget: l.fyBudget, ytdActual: l.ytdActual }));
  const want = (sp.ride ?? "").toUpperCase();
  const ride = want === "ALL" ? null : rides.find((r) => r.code === want) ?? rides.find((r) => r.fyBudget > 0) ?? rides[0] ?? null;
  const [rows, status] = await Promise.all([getPRLines(year, ride?.id ?? null), getPRStatusMap(year)]);
  return (
    <div className="pbi pbi-page">
      <PRForm key={`${year}-${ride?.code ?? "ALL"}`} year={year} years={years} rides={rides} ride={ride} rows={rows} status={status} />
    </div>
  );
}
