import { plannedMonths } from "./calc";

/**
 * Builds a first-draft explanation of a ride's variance from the numbers alone:
 * month-by-month actual vs budget, and the work-scope lines that make up the budget.
 * It never invents reasons: everything it says is a fact from the data, phrased as a
 * draft for the engineer in charge to confirm or correct.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STOP = new Set(["spare", "parts", "service", "services", "annual", "maintenance", "replacement", "repair", "system", "general", "items", "required", "train", "trains", "units", "unit"]);

export type DraftItem = { description: string; type: string; planned_month: string; budget: number | null };
export type DraftComment = { month: number; text: string };

export type Missed = { description: string; planned: string; dueMonths: number[]; dueAmount: number; monthActual: number; monthBudget: number; mentioned: number[] };
export type Spike = { month: number; actual: number; budget: number; note: string };

export type VarianceDraft = {
  ytdBudget: number;
  ytdActual: number;
  ytdVar: number;
  reason: string;
  missed: Missed[];
  spikes: Spike[];
  routine: { budgetPerMonth: number; medianActual: number } | null;
  recent: { from: number; to: number; actual: number; budget: number } | null;
  pattern: string;
  outstanding: { description: string; planned: string; amount: number }[];
  text: string; // ready-to-use explanation paragraph(s)
};

const k = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `RM${(a / 1e6).toFixed(2)}m`;
  if (a >= 1e3) return `RM${Math.round(a / 1e3)}k`;
  return `RM${Math.round(a)}`;
};
const span = (ms: number[]) => {
  if (!ms.length) return "";
  if (ms.length === 12) return "Jan–Dec";
  const runs: string[] = [];
  let s = ms[0], p = ms[0];
  for (const m of [...ms.slice(1), 99]) {
    if (m === p + 1) p = m;
    else {
      runs.push(s === p ? MONTHS[s - 1] : `${MONTHS[s - 1]}–${MONTHS[p - 1]}`);
      s = p = m;
    }
  }
  return runs.join(", ");
};

function mentionedIn(desc: string, comments: DraftComment[]) {
  const words = [...new Set(desc.toLowerCase().match(/[a-z]{5,}/g) ?? [])].filter((w) => !STOP.has(w));
  if (!words.length) return [];
  const need = words.length >= 3 ? 2 : 1;
  return comments.filter((c) => words.filter((w) => c.text.toLowerCase().includes(w)).length >= need).map((c) => c.month);
}

/** The commentary line with the largest RM amount in that month — evidence for a big month. */
function evidence(comments: DraftComment[], month: number) {
  const c = comments.find((x) => x.month === month);
  if (!c) return "";
  let best = "", bestV = 0;
  for (const raw of c.text.split("\n")) {
    const l = raw.replace(/^\s*[-•\d)]+\s*/, "").trim();
    for (const m of l.matchAll(/RM\s?([\d,]+(?:\.\d+)?)\s?(k|mil|m)?\b/gi)) {
      let v = Number(m[1].replace(/,/g, ""));
      const u = (m[2] || "").toLowerCase();
      if (u === "k") v *= 1e3;
      else if (u === "m" || u === "mil") v *= 1e6;
      if (v > bestV) { bestV = v; best = l; }
    }
  }
  return best ? (best.length > 110 ? best.slice(0, 107) + "…" : best) : "";
}

export function draftVariance(
  budget: number[],
  actual: (number | null)[],
  items: DraftItem[],
  comments: DraftComment[],
  M: number,
  code = "",
): VarianceDraft {
  const a = actual.map((v) => v ?? 0);
  const ytdBudget = budget.slice(0, M).reduce((s, v) => s + v, 0);
  const ytdActual = a.slice(0, M).reduce((s, v) => s + v, 0);
  const ytdVar = ytdActual - ytdBudget;
  const cm = comments.filter((c) => c.month <= M);

  // Work-scope phasing: spread each line evenly over its planned months.
  const parsed = items
    .filter((i) => (i.budget ?? 0) > 0)
    .map((i) => ({ ...i, ms: plannedMonths(i.planned_month), b: i.budget ?? 0 }))
    .filter((i) => i.ms.length);
  const recurring = parsed.filter((i) => i.ms.length >= 10);
  const scheduled = parsed.filter((i) => i.ms.length < 10);

  // Scheduled lines due by month M with no matching spend.
  // Money spent above the routine (Jan–Dec) budget in the planned month, plus half of the next month's
  // (late invoices), is handed to that month's scheduled lines, largest first. A line that gets less than
  // half of its share is reported as having no matching spend.
  const routinePer = recurring.reduce((s, i) => s + i.b / i.ms.length, 0);
  const above = (m: number) => (m >= 1 && m <= M ? Math.max(0, a[m - 1] - routinePer) : 0);
  const covered = new Map<DraftItem, number>();
  const pool: number[] = Array.from({ length: 13 }, (_, m) => (m === 0 ? 0 : above(m)));
  for (let m = 1; m <= M; m++) {
    const due = scheduled.filter((it) => it.ms.includes(m)).sort((x, y) => y.b / y.ms.length - x.b / x.ms.length);
    if (!due.length) continue;
    let avail = pool[m] + 0.5 * (m + 1 <= M ? pool[m + 1] : 0);
    for (const it of due) {
      const share = it.b / it.ms.length;
      const got = Math.min(share, avail);
      avail -= got;
      covered.set(it, (covered.get(it) ?? 0) + (got >= share * 0.5 ? share : 0));
    }
  }
  const missed: Missed[] = [];
  for (const it of scheduled) {
    const due = it.ms.filter((m) => m <= M);
    if (!due.length) continue;
    const dueAmount = (it.b / it.ms.length) * due.length;
    const unmet = dueAmount - (covered.get(it) ?? 0);
    const mA = due.reduce((s, m) => s + a[m - 1], 0);
    const mB = due.reduce((s, m) => s + budget[m - 1], 0);
    // Planned months where total spend reached ~budget are not reported, whatever the split.
    if (unmet >= Math.max(20000, dueAmount * 0.5) && mA < mB * 0.9) {
      missed.push({
        description: it.description,
        planned: it.planned_month,
        dueMonths: due,
        dueAmount: unmet,
        monthActual: due.reduce((s, m) => s + a[m - 1], 0),
        monthBudget: due.reduce((s, m) => s + budget[m - 1], 0),
        mentioned: mentionedIn(it.description, cm),
      });
    }
  }
  missed.sort((x, y) => y.dueAmount - x.dueAmount);

  // Months well above budget, with the commentary line that explains them if there is one.
  const spikes: Spike[] = [];
  for (let m = 1; m <= M; m++) {
    const over = a[m - 1] - budget[m - 1];
    if (over >= Math.max(100000, budget[m - 1] * 0.5)) spikes.push({ month: m, actual: a[m - 1], budget: budget[m - 1], note: evidence(comments, m) });
  }

  // Routine (Jan–Dec) lines vs the typical month's spend.
  let routine: VarianceDraft["routine"] = null;
  if (recurring.length && M >= 3) {
    const per = recurring.reduce((s, i) => s + i.b / i.ms.length, 0);
    const sorted = a.slice(0, M).sort((x, y) => x - y);
    const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    routine = { budgetPerMonth: per, medianActual: med };
  }

  // Recent trend: last three months up to M.
  const from = Math.max(1, M - 2);
  const recent = M >= 3 ? { from, to: M, actual: a.slice(from - 1, M).reduce((s, v) => s + v, 0), budget: budget.slice(from - 1, M).reduce((s, v) => s + v, 0) } : null;

  // Shape of the year: did spend run ahead early and fall behind later?
  let cum = 0, peakOver = 0, peakMonth = 0, flip = 0;
  for (let m = 1; m <= M; m++) {
    cum += a[m - 1] - budget[m - 1];
    if (cum > peakOver) { peakOver = cum; peakMonth = m; }
    if (peakOver > 0 && cum < 0 && !flip) flip = m;
  }
  let pattern = "";
  if (peakOver > 50000 && ytdVar < 0 && flip) pattern = `Spend ran ahead of budget early in the year (up to ${k(peakOver)} over by ${MONTHS[peakMonth - 1]}) and fell behind from ${MONTHS[flip - 1]}.`;
  else if (ytdVar < 0 && peakOver <= 50000) pattern = `Spend has been below budget for most of the year.`;
  else if (ytdVar > 0) pattern = `Spend is above budget year to date.`;

  // Suggested reason (the engineer confirms or changes it).
  const under = -ytdVar;
  const missedSum = missed.reduce((s, x) => s + x.dueAmount, 0);
  void routinePer;
  let reason = "";
  if (ytdVar < 0) {
    if (missedSum >= under * 0.4) reason = "Not yet carried out";
    else if (peakOver > under * 0.3 && flip) reason = "Timing difference (PO / invoice pending)";
    else reason = "Lower cost than budgeted";
  } else if (ytdVar > 0) reason = "Other";

  const outstanding = scheduled
    .filter((it) => it.ms.some((m) => m > M))
    .map((it) => ({ description: it.description, planned: it.planned_month, amount: (it.b / it.ms.length) * it.ms.filter((m) => m > M).length }))
    .filter((x) => x.amount >= 20000)
    .sort((x, y) => y.amount - x.amount);

  // ---- text ----
  const L: string[] = [];
  const mon = MONTHS[M - 1];
  L.push(
    `${code ? code + ": " : ""}YTD ${mon} actual ${k(ytdActual)} vs budget ${k(ytdBudget)} — ${k(ytdVar)} ${ytdVar < 0 ? "below" : "above"} budget (${ytdBudget ? Math.round((ytdVar / ytdBudget) * 100) : 0}%).`,
  );
  if (pattern) L.push(pattern);
  if (missed.length) {
    L.push("Scheduled work-scope items with no matching spend around their planned month:");
    missed.slice(0, 5).forEach((x) =>
      L.push(
        `- ${x.description} (planned ${x.planned}, ${k(x.dueAmount)} not matched by spend; ${span(x.dueMonths)} actual ${k(x.monthActual)} vs budget ${k(x.monthBudget)})` +
          (x.mentioned.length ? ` — mentioned in ${x.mentioned.map((m) => MONTHS[m - 1]).join(", ")} notes, confirm whether done` : ""),
      ),
    );
  }
  if (routine && routine.budgetPerMonth > 0) {
    const r = routine.medianActual / routine.budgetPerMonth;
    if (r < 0.7 || r > 1.3)
      L.push(`Routine monthly works (Jan–Dec lines) are budgeted at ${k(routine.budgetPerMonth)}/month; a typical month's actual is ${k(routine.medianActual)}.`);
  }
  if (spikes.length) {
    L.push("Months well above budget:");
    spikes.slice(0, 4).forEach((s) => L.push(`- ${MONTHS[s.month - 1]}: actual ${k(s.actual)} vs budget ${k(s.budget)} (+${k(s.actual - s.budget)})${s.note ? ` — ${s.note}` : ""}`));
  }
  if (recent && recent.budget > 0 && Math.abs(recent.actual - recent.budget) >= 50000)
    L.push(`Last three months (${MONTHS[recent.from - 1]}–${MONTHS[recent.to - 1]}): actual ${k(recent.actual)} vs budget ${k(recent.budget)}.`);
  if (outstanding.length) L.push(`Still planned after ${mon}: ${outstanding.slice(0, 4).map((o) => `${o.description} (${o.planned}, ${k(o.amount)})`).join("; ")}.`);

  return { ytdBudget, ytdActual, ytdVar, reason, missed, spikes, routine, recent, pattern, outstanding, text: L.join("\n") };
}
