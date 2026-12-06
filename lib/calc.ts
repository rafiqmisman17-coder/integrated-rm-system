/** Pure calculation rules shared by server pages and client visuals (same rules as the Excel tracker). */
export type Status = "Over budget" | "Above plan" | "On track" | "No budget" | "–";

const sum = (a: (number | null)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);

export function statusOf(fyBudget: number, ytdPlan: number, ytdActual: number): Status {
  if (fyBudget === 0) return ytdActual === 0 ? "–" : "No budget";
  if (ytdActual > fyBudget) return "Over budget";
  if (ytdActual > ytdPlan) return "Above plan";
  return "On track";
}

export function derive(budget: number[], actual: (number | null)[], rpt: number) {
  const fyBudget = sum(budget);
  const ytdPlan = sum(budget.slice(0, rpt));
  const ytdActual = sum(actual.slice(0, rpt));
  return {
    fyBudget,
    ytdPlan,
    ytdActual,
    fyActual: sum(actual),
    balance: fyBudget - ytdActual,
    util: fyBudget ? ytdActual / fyBudget : null,
    status: statusOf(fyBudget, ytdPlan, ytdActual),
  };
}
