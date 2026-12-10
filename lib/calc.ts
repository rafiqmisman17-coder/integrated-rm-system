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

const MON: Record<string, number> = { jan: 1, feb: 2, mar: 3, mac: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, ogo: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dis: 12 };

/**
 * Reads the free-text "Planned month" of a work-scope line ("Jun", "Jan-Dec", "Mar & Sep", "Jan, May & Sept.",
 * "Q2", "Monthly") into month numbers. Returns [] when it can't tell.
 */
export function plannedMonths(text: string): number[] {
  const t = (text || "").toLowerCase().trim();
  if (!t || t === "-") return [];
  if (/monthly|every month|all year|whole year/.test(t)) return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const out = new Set<number>();
  const q = t.match(/q([1-4])/g);
  q?.forEach((x) => {
    const n = Number(x[1]);
    for (let m = n * 3 - 2; m <= n * 3; m++) out.add(m);
  });
  const re = /([a-z]{3})[a-z]*\.?\s*(?:-|–|to)\s*([a-z]{3})[a-z]*/g;
  let m: RegExpExecArray | null;
  let rest = t;
  while ((m = re.exec(t))) {
    const a = MON[m[1]], b = MON[m[2]];
    if (a && b) {
      for (let k = a; k <= (b >= a ? b : b + 12); k++) out.add(((k - 1) % 12) + 1);
      rest = rest.replace(m[0], " ");
    }
  }
  (rest.match(/[a-z]{3,}/g) ?? []).forEach((w) => {
    const n = MON[w.slice(0, 3)];
    if (n) out.add(n);
  });
  return [...out].sort((a, b) => a - b);
}
