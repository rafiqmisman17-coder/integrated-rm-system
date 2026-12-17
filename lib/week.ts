/** Weeks run Saturday → Friday. Dates are plain YYYY-MM-DD strings (Malaysia calendar days). */

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const toDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
const toISO = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, n: number) {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

/** The Saturday on or before the given day. */
export function weekStart(iso: string) {
  const d = toDate(iso);
  const back = (d.getUTCDay() + 1) % 7; // Sat=6 → 0, Sun=0 → 1, … Fri=5 → 6
  d.setUTCDate(d.getUTCDate() - back);
  return toISO(d);
}

/** Week number in the year of the week's Friday: week 1 is the Sat–Fri week that contains 1 January. */
export function weekNo(startIso: string) {
  const fri = addDays(startIso, 6);
  const y = Number(fri.slice(0, 4));
  const first = weekStart(`${y}-01-01`);
  return { year: y, no: Math.round((toDate(startIso).getTime() - toDate(first).getTime()) / (7 * 86400000)) + 1 };
}

export function weekLabel(startIso: string) {
  const end = addDays(startIso, 6);
  const s = toDate(startIso), e = toDate(end);
  const sm = MON[s.getUTCMonth()], em = MON[e.getUTCMonth()];
  const range =
    s.getUTCFullYear() !== e.getUTCFullYear()
      ? `${s.getUTCDate()} ${sm} ${s.getUTCFullYear()} – ${e.getUTCDate()} ${em} ${e.getUTCFullYear()}`
      : sm === em
        ? `${s.getUTCDate()}–${e.getUTCDate()} ${em} ${e.getUTCFullYear()}`
        : `${s.getUTCDate()} ${sm} – ${e.getUTCDate()} ${em} ${e.getUTCFullYear()}`;
  const { year, no } = weekNo(startIso);
  return { short: `Wk ${no}`, range, full: `Wk ${no} · ${range}`, year, no, end };
}
