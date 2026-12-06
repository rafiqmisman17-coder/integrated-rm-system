import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getLineByCode, getLines, getWorkItems, reportMonthFor } from "@/lib/data";
import { saveLineBudget } from "@/app/actions";
import { currentYear } from "@/lib/format";
import ActionForm from "@/components/ActionForm";
import BudgetEditor from "@/components/BudgetEditor";

export default async function LineBudgetPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const { code } = await params;
  const sp = await searchParams;
  const line = await getLineByCode(decodeURIComponent(code));
  if (!line) notFound();
  const year = Number(sp.year) || currentYear() + 1;
  const [rpt, prevRpt] = await Promise.all([reportMonthFor(year), reportMonthFor(year - 1)]);
  const [lines, prevLines, items] = await Promise.all([getLines(year, rpt, { includeInactive: true }), getLines(year - 1, prevRpt, { includeInactive: true }), getWorkItems(line.id, year)]);
  const l = lines.find((x) => x.id === line.id)!;
  const p = prevLines.find((x) => x.id === line.id);
  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>{l.code} · {year} budget</h1>
          <div className="sub">{l.name}{l.engineer ? ` · ${l.engineer}` : ""} · <Link href={`/budget?year=${year}`}>← All rides</Link> · <Link href={`/rides/${l.code}?year=${year}`}>Ride page</Link></div>
        </div>
      </div>
      <ActionForm action={saveLineBudget.bind(null, l.id, year)} key={`${l.id}-${year}`}>
        <BudgetEditor
          year={year}
          months={l.budget}
          items={items.map((w) => ({
            description: w.description, type: w.type, qty: w.qty, planned_month: w.planned_month, gl: w.gl,
            budget: w.budget === null ? w.budget_text : String(w.budget), justification: w.justification,
          }))}
          prev={p ? { budget: p.budget, actual: p.actual } : null}
        />
      </ActionForm>
    </div>
  );
}
