import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getPRs, getCommentary, getLineByCode, getLines, getWorkItems, listYears, reportMonthFor } from "@/lib/data";
import { MONTHS } from "@/lib/constants";
import { currentYear } from "@/lib/format";
import RideReport from "@/components/pbi/RideReport";
import CommentaryPanel from "@/components/pbi/CommentaryPanel";
import PRTracker from "@/components/pbi/PRTracker";

export default async function RidePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const { code } = await params;
  const sp = await searchParams;
  const line = await getLineByCode(decodeURIComponent(code));
  if (!line) notFound();
  const years = await listYears();
  const year = Number(sp.year) || currentYear();
  const rpt = await reportMonthFor(year);
  const prevRpt = await reportMonthFor(year - 1);
  const [all, prevAll, items, comments] = await Promise.all([
    getLines(year, rpt, { includeInactive: true }),
    getLines(year - 1, prevRpt, { includeInactive: true }),
    getWorkItems(line.id, year),
    getCommentary(line.id, year),
  ]);
  const prs = await getPRs(line.id, year);
  const l = all.find((x) => x.id === line.id)!;
  const prev = prevAll.find((x) => x.id === line.id);
  const hasPrev = prev && (prev.fyBudget > 0 || prev.fyActual !== 0);

  return (
    <div className="pbi">
      <RideReport
        code={l.code}
        name={l.name}
        engineer={l.engineer}
        section={l.section}
        remarks={l.remarks}
        year={year}
        years={years}
        rpt={rpt}
        budget={l.budget}
        actual={l.actual}
        prev={hasPrev ? { budget: prev!.budget, actual: prev!.actual } : null}
        items={items}
      />
      <PRTracker lineId={l.id} year={year} code={l.code} initial={prs} key={`pr-${l.id}-${year}`} />
      <CommentaryPanel lineId={l.id} year={year} initial={comments} key={`${l.id}-${year}`} />
    </div>
  );
}
