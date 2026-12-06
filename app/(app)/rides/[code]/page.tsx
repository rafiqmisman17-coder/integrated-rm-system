import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getCommentary, getLineByCode, getLines, getWorkItems, listYears, reportMonthFor } from "@/lib/data";
import { saveCommentary } from "@/app/actions";
import { MONTHS } from "@/lib/constants";
import { currentYear } from "@/lib/format";
import ActionForm from "@/components/ActionForm";
import RideReport from "@/components/pbi/RideReport";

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
      <section className="pbi-visual">
        <header>
          <div>
            <h3>Monthly commentary {year}</h3>
            <p>Big-ticket items, late postings and reasons for variance. Type, then save.</p>
          </div>
        </header>
        <ActionForm action={saveCommentary.bind(null, l.id, year)} key={`${l.id}-${year}`}>
          <div className="pbi-comments">
            {MONTHS.map((m, i) => (
              <label key={m} className={comments[i] ? "has" : ""}>
                <span>{m}</span>
                <textarea name={`c${i + 1}`} defaultValue={comments[i]} rows={comments[i] ? Math.min(8, comments[i].split("\n").length + 1) : 2} />
              </label>
            ))}
          </div>
          <div className="row" style={{ marginTop: 12 }}><button className="primary" type="submit">Save commentary</button></div>
        </ActionForm>
      </section>
    </div>
  );
}
