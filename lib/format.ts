const full = new Intl.NumberFormat("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });

export function rm(n: number) {
  return `RM ${full.format(n || 0)}`;
}

export function rm0(n: number) {
  return `RM ${whole.format(Math.round(n || 0))}`;
}

/** Compact: RM 12.3k / RM 1.24M — for axis ticks and tight labels. */
export function rmShort(n: number) {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `RM ${(n / 1_000_000).toFixed(a >= 10_000_000 ? 1 : 2)}M`;
  if (a >= 1_000) return `RM ${(n / 1_000).toFixed(a >= 100_000 ? 0 : 1)}k`;
  return `RM ${whole.format(n)}`;
}

export function pct(n: number, digits = 0) {
  if (!isFinite(n)) return "–";
  return `${(n * 100).toFixed(digits)}%`;
}

export function fmtDate(iso: string) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1];
  return `${String(d).padStart(2, "0")} ${mon} ${y}`;
}

export function todayISO() {
  // Malaysia time (UTC+8), so "today" matches the user's calendar.
  const d = new Date(Date.now() + 8 * 3600_000);
  return d.toISOString().slice(0, 10);
}

export function currentYear() {
  return Number(todayISO().slice(0, 4));
}

const n0f = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
/** Excel-style #,##0; negatives in brackets-free minus. Blank for null. */
export function n0(n: number | null | undefined) {
  if (n === null || n === undefined || !isFinite(n)) return "";
  const r = Math.round(n);
  return r === 0 ? "0" : n0f.format(r);
}

/** Value for an <input>: plain number with 2dp max, blank for null. */
export function inputVal(n: number | null | undefined) {
  if (n === null || n === undefined) return "";
  return String(Math.round(n * 100) / 100);
}
