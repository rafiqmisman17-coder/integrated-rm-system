"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { plannedMonths } from "@/lib/calc";
import { draftVariance, type VarianceDraft } from "@/lib/varianceDraft";
import { saveVarianceNote } from "@/app/actions";
import { Visual } from "./PowerDashboard";

/* ------------------------------------------------------------------ types */

type ALine = { id: number; code: string; name: string; section: "ride" | "r494"; engineer: string; budget: number[]; actual: (number | null)[]; ly: (number | null)[] };
type AItem = { line_id: number; description: string; type: string; planned_month: string; budget: number | null };
type AComment = { line_id: number; month: number; text: string };
type ANote = { line_id: number; month: number; reason: string; explanation: string; expected: string; impact: string; impact_note: string; updated_at: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const REASONS = [
  "Not yet carried out",
  "Deferred to next year",
  "Cancelled / not required",
  "Timing difference (PO / invoice pending)",
  "Lower cost than budgeted",
  "Other",
];
const IMPACTS = ["No impact", "Low – being monitored", "Medium – action planned", "High – reliability / safety risk"];
const C_UNDER = "#257de0";
const C_OVER = "#dc3c3d";
const C_TOTAL = "#605e5c";

/* ------------------------------------------------------------- formatting */

const nf0 = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
const n0 = (v: number | null | undefined) => (v === null || v === undefined || !isFinite(v) ? "" : nf0.format(Math.round(v)));
const short = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return nf0.format(Math.round(v));
};
/** Finance style: RM2.2m / RM850k */
const rmWords = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e6) return `RM${(a / 1e6).toFixed(1)}m`;
  if (a >= 1e3) return `RM${Math.round(a / 1e3)}k`;
  return `RM${nf0.format(Math.round(a))}`;
};
const pct = (v: number | null, d = 0) => (v === null || !isFinite(v) ? "–" : `${(v * 100).toFixed(d)}%`);
const signed = (v: number) => (v > 0 ? `+${n0(v)}` : n0(v));
const sum = (a: (number | null)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);
const rideName = (n: string) => n.match(/\(([^)]+)\)/)?.[1] ?? n;

const STOP = new Set(["spare", "parts", "service", "services", "annual", "maintenance", "replacement", "repair", "system", "general", "items", "required", "train", "trains", "units", "unit"]);
function mentions(desc: string, texts: { month: number; text: string }[]) {
  const words = [...new Set(desc.toLowerCase().match(/[a-z]{5,}/g) ?? [])].filter((w) => !STOP.has(w));
  if (!words.length) return [];
  const need = words.length >= 3 ? 2 : 1;
  return texts.filter((c) => words.filter((w) => c.text.toLowerCase().includes(w)).length >= need).map((c) => c.month);
}

/* ---------------------------------------------------------------- waterfall */

function Waterfall({ start, steps, end, labels }: { start: number; steps: { label: string; value: number }[]; end: number; labels: [string, string] }) {
  const [hover, setHover] = useState<number | null>(null);
  const bars: { label: string; from: number; to: number; kind: "total" | "under" | "over" }[] = [{ label: labels[0], from: 0, to: start, kind: "total" }];
  let run = start;
  steps.forEach((s) => {
    bars.push({ label: s.label, from: run, to: run + s.value, kind: s.value < 0 ? "under" : "over" });
    run += s.value;
  });
  bars.push({ label: labels[1], from: 0, to: end, kind: "total" });
  const w = Math.max(560, bars.length * 64);
  const h = 260, pad = { l: 52, r: 8, t: 18, b: 46 };
  const max = Math.max(...bars.map((b) => Math.max(b.from, b.to))) * 1.05 || 1;
  const y = (v: number) => pad.t + (h - pad.t - pad.b) * (1 - v / max);
  const band = (w - pad.l - pad.r) / bars.length;
  const bw = Math.min(40, band * 0.62);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  return (
    <div style={{ overflowX: "auto" }}>
      <div className="pbi-legend">
        <span><i style={{ background: C_TOTAL }} />Total</span>
        <span><i style={{ background: C_UNDER }} />Below budget</span>
        <span><i style={{ background: C_OVER }} />Above budget</span>
      </div>
      <svg width={w} height={h} role="img" aria-label="Bridge from budget to actual" onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t ? "#e7e7e7" : "#c2c2c2"} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="pbi-tick">{short(t)}</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = pad.l + band * i + (band - bw) / 2;
          const top = y(Math.max(b.from, b.to));
          const hh = Math.max(1, Math.abs(y(b.from) - y(b.to)));
          const color = b.kind === "total" ? C_TOTAL : b.kind === "under" ? C_UNDER : C_OVER;
          const val = b.kind === "total" ? b.to : b.to - b.from;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} opacity={hover === null || hover === i ? 1 : 0.5}>
              <rect x={pad.l + band * i} y={pad.t} width={band} height={h - pad.t - pad.b} fill="transparent" />
              <rect x={x} y={top} width={bw} height={hh} fill={color} rx={2} />
              {i < bars.length - 1 && (
                <line x1={x + bw} x2={x + band} y1={y(b.to)} y2={y(b.to)} stroke="#a19f9d" strokeDasharray="3 3" />
              )}
              <text x={x + bw / 2} y={top - 5} textAnchor="middle" className="pbi-tick" fill="#252423" fontWeight={600}>
                {b.kind === "total" ? short(val) : (val > 0 ? "+" : "−") + short(Math.abs(val))}
              </text>
              <text x={x + bw / 2} y={h - pad.b + 14} textAnchor="middle" className="pbi-tick" fontWeight={b.kind === "total" ? 700 : 400}>
                {b.label}
              </text>
              {hover === i && b.kind !== "total" && (
                <text x={x + bw / 2} y={h - pad.b + 30} textAnchor="middle" className="pbi-tick">{n0(val)}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* --------------------------------------------------------------- main */

export default function VarianceAnalysis({
  year,
  years,
  rptDefault,
  hasLY,
  lines,
  items,
  comments,
  notes: initialNotes,
}: {
  year: number;
  years: number[];
  rptDefault: number;
  hasLY: boolean;
  lines: ALine[];
  items: AItem[];
  comments: AComment[];
  notes: ANote[];
}) {
  const [month, setMonth] = useState(rptDefault);
  const [scope, setScope] = useState<"all" | "ride">("all");
  const [topN, setTopN] = useState(10);
  const [sel, setSel] = useState<number | null>(null);
  const [notes, setNotes] = useState<ANote[]>(initialNotes);
  const [copied, setCopied] = useState(false);
  const M = month;
  const mon = `${MONTHS[M - 1]}'${String(year).slice(2)}`;

  const rows = useMemo(
    () =>
      lines
        .filter((l) => scope === "all" || l.section === "ride")
        .map((l) => {
          const mtdB = l.budget[M - 1];
          const mtdA = l.actual[M - 1] ?? 0;
          const ytdB = sum(l.budget.slice(0, M));
          const ytdA = sum(l.actual.slice(0, M));
          const mtdLY = l.ly[M - 1];
          const ytdLY = sum(l.ly.slice(0, M));
          const draft = draftVariance(
            l.budget,
            l.actual,
            items.filter((i) => i.line_id === l.id),
            comments.filter((c) => c.line_id === l.id),
            M,
            l.code,
          );
          return { ...l, mtdB, mtdA, mtdVar: mtdA - mtdB, ytdB, ytdA, ytdVar: ytdA - ytdB, mtdLY: mtdLY ?? 0, ytdLY, fyB: sum(l.budget), draft };
        })
        .filter((r) => r.ytdB !== 0 || r.ytdA !== 0 || r.mtdB !== 0 || r.mtdA !== 0)
        .sort((a, b) => a.ytdVar - b.ytdVar),
    [lines, scope, M, items, comments],
  );
  const T = rows.reduce(
    (s, r) => ({ mtdB: s.mtdB + r.mtdB, mtdA: s.mtdA + r.mtdA, ytdB: s.ytdB + r.ytdB, ytdA: s.ytdA + r.ytdA, mtdLY: s.mtdLY + r.mtdLY, ytdLY: s.ytdLY + r.ytdLY }),
    { mtdB: 0, mtdA: 0, ytdB: 0, ytdA: 0, mtdLY: 0, ytdLY: 0 },
  );
  const noteFor = (id: number) => notes.find((n) => n.line_id === id && n.month === M);
  const lohi = (v: number) => (v < 0 ? "lower" : "higher");

  const headline =
    `MTD ${mon} R&M is ${rmWords(T.mtdA - T.mtdB)} ${lohi(T.mtdA - T.mtdB)} than Budget` +
    (hasLY ? ` and ${rmWords(T.mtdA - T.mtdLY)} ${lohi(T.mtdA - T.mtdLY)} than LY` : "") +
    `, while YTD ${mon} R&M is ${rmWords(T.ytdA - T.ytdB)} ${lohi(T.ytdA - T.ytdB)} than Budget` +
    (hasLY ? ` and ${rmWords(T.ytdA - T.ytdLY)} ${lohi(T.ytdA - T.ytdLY)} than LY` : "") +
    ".";

  // Main drivers: the largest absolute YTD variances.
  const drivers = [...rows].sort((a, b) => Math.abs(b.ytdVar) - Math.abs(a.ytdVar)).slice(0, topN);
  const steps = drivers.slice(0, 8).map((d) => ({ label: d.code, value: d.ytdVar }));
  const rest = T.ytdA - T.ytdB - steps.reduce((s, x) => s + x.value, 0);
  if (Math.abs(rest) >= 1) steps.push({ label: "Others", value: rest });

  /* ---------- reply draft ---------- */
  const [useSystem, setUseSystem] = useState(true);
  const reply = useMemo(() => {
    type Eff = { reason: string; explanation: string; expected: string; impact: string; impact_note: string; system: boolean };
    const eff = (d: (typeof drivers)[number]): Eff | null => {
      const n = noteFor(d.id);
      if (n && (n.reason || n.explanation)) return { ...n, system: false };
      if (!useSystem) return null;
      const body = d.draft.text.split("\n").slice(1).join("\n");
      return { reason: d.draft.reason, explanation: body, expected: "", impact: "", impact_note: "", system: true };
    };
    const tail = (t: string) => {
      const x = (t || "").trim();
      if (!x) return "";
      return x.includes("\n") ? "\n" + x.split("\n").map((l) => "    " + l.trim()).join("\n") : " " + x;
    };
    const head = (d: (typeof drivers)[number], e: Eff) =>
      `- ${d.code} (${rideName(d.name)}): YTD ${rmWords(d.ytdVar)} ${lohi(d.ytdVar)} than budget (${n0(d.ytdA)} vs ${n0(d.ytdB)})` +
      (e.system ? ` [system draft — to be confirmed${d.engineer ? ` by ${d.engineer}` : ""}]` : "");
    const L: string[] = [headline, "", "Main drivers (largest YTD variance first), based on monthly actual vs budget and the approved work scope:"];
    const all = drivers.map((d) => ({ d, e: eff(d) }));
    const q1 = all.filter((x) => x.e && x.e.reason === "Not yet carried out");
    const q2 = all.filter((x) => x.e && /Deferred|Cancelled|Timing/.test(x.e.reason));
    const other = all.filter((x) => x.e && !/Not yet|Deferred|Cancelled|Timing/.test(x.e.reason));
    const pending = all.filter((x) => !x.e);

    L.push("", "1. Major R&M works budgeted but not yet carried out:");
    if (q1.length) q1.forEach(({ d, e }) => L.push(head(d, e!) + "." + tail(e!.explanation)));
    else L.push("- None identified.");
    L.push("", "2. Deferment, cancellation or timing differences of planned maintenance works:");
    if (q2.length) q2.forEach(({ d, e }) => L.push(head(d, e!) + ` — ${e!.reason}.` + tail(e!.explanation)));
    else L.push("- None identified.");
    if (other.length) {
      L.push("", "Other variances:");
      other.forEach(({ d, e }) => L.push(head(d, e!) + (e!.reason ? ` — ${e!.reason}.` : ".") + tail(e!.explanation)));
    }

    L.push("", "3. Expected timing for completion of the outstanding maintenance activities:");
    let any3 = false;
    [...q1, ...q2].forEach(({ d, e }) => {
      if (e!.expected) {
        L.push(`- ${d.code}: ${e!.expected}`);
        any3 = true;
      } else if (d.draft.missed.length) {
        L.push(`- ${d.code}: ${d.draft.missed.slice(0, 3).map((m) => m.description).join("; ")} — completion date to be confirmed${d.engineer ? ` by ${d.engineer}` : ""}.`);
        any3 = true;
      }
    });
    const later = drivers.filter((d) => d.draft.outstanding.length);
    if (later.length) {
      L.push(`- Still scheduled after ${MONTHS[M - 1]} per work scope: ` + later.slice(0, 6).map((d) => `${d.code} (${d.draft.outstanding.slice(0, 2).map((o) => `${o.description}, ${o.planned}`).join("; ")})`).join("; ") + ".");
      any3 = true;
    }
    if (!any3) L.push("- To be confirmed.");

    L.push("", "4. Impact on ride/facility maintenance requirements, operational reliability or safety compliance:");
    const withImpact = all.filter((x) => x.e && x.e.impact);
    const risky = withImpact.filter((x) => !x.e!.impact.startsWith("No impact"));
    risky.forEach(({ d, e }) => L.push(`- ${d.code}: ${e!.impact}.` + tail(e!.impact_note)));
    const safe = withImpact.filter((x) => x.e!.impact.startsWith("No impact")).map((x) => x.d.code);
    if (safe.length) L.push(`- No impact on maintenance requirements, operational reliability or safety compliance: ${safe.join(", ")}.`);
    const tbc = all.filter((x) => !x.e || !x.e.impact).map((x) => x.d.code);
    if (tbc.length) L.push(`- To be confirmed by the engineers in charge: ${tbc.join(", ")}.`);

    if (pending.length) L.push("", `[No explanation yet: ${pending.map(({ d }) => `${d.code}${d.engineer ? ` (${d.engineer})` : ""}`).join(", ")}]`);
    return L.join("\n");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headline, drivers, notes, M, useSystem]);

  const explained = drivers.filter((d) => noteFor(d.id)?.reason || noteFor(d.id)?.explanation).length;
  const selRow = rows.find((r) => r.id === sel) ?? null;

  return (
    <>
      <div className="pbi-titlebar" style={{ paddingTop: 18 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="pbi-title">Variance analysis</h1>
          <p className="pbi-subtitle">Why R&amp;M spend is above or below budget{hasLY ? " and last year" : ""} · month-to-date and year-to-date · FY{year}</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="pbi-yeartabs">
            {years.map((y) => <Link key={y} href={`/analysis?year=${y}`} className={y === year ? "on" : ""}>FY{y}</Link>)}
          </div>
        </div>
      </div>

      <div className="va-controls">
        <label className="pbi-fcard">
          <span>Month</span>
          <select value={M} onChange={(e) => { setMonth(Number(e.target.value)); setSel(null); }}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m} {year}</option>)}
          </select>
        </label>
        <div className="pbi-fcard">
          <span>Scope</span>
          <div className="pbi-seg">
            <button type="button" className={scope === "all" ? "on" : ""} onClick={() => setScope("all")}>All R&amp;M (incl. 494)</button>
            <button type="button" className={scope === "ride" ? "on" : ""} onClick={() => setScope("ride")}>Rides only</button>
          </div>
        </div>
        <label className="pbi-fcard">
          <span>Drivers to explain</span>
          <select value={topN} onChange={(e) => setTopN(Number(e.target.value))}>
            {[5, 8, 10, 15, 30].map((n) => <option key={n} value={n}>Top {n} by YTD variance</option>)}
          </select>
        </label>
        {!hasLY && (
          <div className="va-ly">
            <b>LY comparison is off.</b> FY{year - 1} actuals aren&apos;t in the system yet. Upload the FY{year - 1} tracker on{" "}
            <Link href="/upload">Upload Excel</Link> or key them in on <Link href={`/actuals?year=${year - 1}`}>Monthly actuals FY{year - 1}</Link>.
          </div>
        )}
      </div>

      <div className="va-headline">
        <p>{headline}</p>
        <span>Same wording as the finance query, calculated from this system ({scope === "all" ? "rides + R&M 494" : "rides only"}).</span>
      </div>

      <div className="pbi-cards">
        <div className="pbi-card"><span>MTD {mon} budget</span><b>{short(T.mtdB)}</b><em>Actual {n0(T.mtdA)}</em></div>
        <div className="pbi-card accent">
          <span>MTD vs budget</span>
          <b className={T.mtdA - T.mtdB > 0 ? "bad" : ""}>{(T.mtdA - T.mtdB > 0 ? "+" : "−") + short(Math.abs(T.mtdA - T.mtdB))}</b>
          <em>{T.mtdB ? `${pct((T.mtdA - T.mtdB) / T.mtdB)} vs budget` : ""}{hasLY ? ` · LY ${short(T.mtdLY)}` : ""}</em>
        </div>
        <div className="pbi-card"><span>YTD {mon} budget</span><b>{short(T.ytdB)}</b><em>Actual {n0(T.ytdA)}</em></div>
        <div className="pbi-card accent">
          <span>YTD vs budget</span>
          <b className={T.ytdA - T.ytdB > 0 ? "bad" : ""}>{(T.ytdA - T.ytdB > 0 ? "+" : "−") + short(Math.abs(T.ytdA - T.ytdB))}</b>
          <em>{T.ytdB ? `${pct((T.ytdA - T.ytdB) / T.ytdB)} vs budget` : ""}{hasLY ? ` · LY ${short(T.ytdLY)}` : ""}</em>
        </div>
        <div className="pbi-card">
          <span>Explanations</span>
          <b className={explained < drivers.length ? "bad" : ""}>{explained}/{drivers.length}</b>
          <em>Top {topN} drivers explained for {mon}</em>
        </div>
      </div>

      <Visual title={`Bridge: YTD ${mon} budget → actual (RM)`} sub="Largest ride variances first; the rest grouped as Others">
        <Waterfall start={T.ytdB} steps={steps} end={T.ytdA} labels={["Budget", "Actual"]} />
      </Visual>

      <Visual title={`Variance by ride — ${mon}`} sub="Negative = spent less than budget. Click a ride to see planned works and write its explanation.">
        <div className="pbi-matrix">
          <table>
            <thead>
              <tr>
                <th>Code</th><th>Ride</th><th>Engineer</th>
                <th className="num">MTD budget</th><th className="num">MTD actual</th><th className="num">MTD var</th>
                <th className="num">YTD budget</th><th className="num">YTD actual</th><th className="num">YTD var</th><th className="num">Var %</th>
                {hasLY && <><th className="num">YTD LY</th><th className="num">vs LY</th></>}
                <th>Explanation</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const n = noteFor(r.id);
                const isDriver = drivers.some((d) => d.id === r.id);
                return (
                  <tr key={r.id} className={sel === r.id ? "sel" : ""} onClick={() => setSel(sel === r.id ? null : r.id)}>
                    <td className="code">{r.code}</td>
                    <td>{rideName(r.name)}</td>
                    <td className="eng" title={r.engineer}>{r.engineer}</td>
                    <td className="num">{n0(r.mtdB)}</td>
                    <td className="num">{n0(r.mtdA)}</td>
                    <td className={`num ${r.mtdVar > 0 ? "neg" : ""}`}>{signed(r.mtdVar)}</td>
                    <td className="num">{n0(r.ytdB)}</td>
                    <td className="num">{n0(r.ytdA)}</td>
                    <td className={`num ${r.ytdVar > 0 ? "neg" : ""}`}><b>{signed(r.ytdVar)}</b></td>
                    <td className="num">{r.ytdB ? pct(r.ytdVar / r.ytdB) : ""}</td>
                    {hasLY && <><td className="num">{n0(r.ytdLY)}</td><td className="num">{signed(r.ytdA - r.ytdLY)}</td></>}
                    <td>
                      {n?.reason || n?.explanation ? (
                        <span className="va-ok">✓ {n.reason || "Explained"}</span>
                      ) : isDriver ? (
                        <span className="va-sys" title="System draft from monthly actual vs budget and work scope">◐ Draft: {r.draft.reason || "check"}</span>
                      ) : (
                        <span className="muted">–</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>Total</td>
                <td className="num">{n0(T.mtdB)}</td><td className="num">{n0(T.mtdA)}</td><td className="num">{signed(T.mtdA - T.mtdB)}</td>
                <td className="num">{n0(T.ytdB)}</td><td className="num">{n0(T.ytdA)}</td><td className="num">{signed(T.ytdA - T.ytdB)}</td>
                <td className="num">{T.ytdB ? pct((T.ytdA - T.ytdB) / T.ytdB) : ""}</td>
                {hasLY && <><td className="num">{n0(T.ytdLY)}</td><td className="num">{signed(T.ytdA - T.ytdLY)}</td></>}
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </Visual>

      {selRow && (
        <ExplainPanel
          key={`${selRow.id}-${M}`}
          row={selRow}
          month={M}
          year={year}
          items={items.filter((i) => i.line_id === selRow.id)}
          comments={comments.filter((c) => c.line_id === selRow.id && c.month <= M).sort((a, b) => a.month - b.month)}
          note={noteFor(selRow.id)}
          draft={selRow.draft}
          onSaved={(n) => setNotes((all) => [...all.filter((x) => !(x.line_id === n.line_id && x.month === n.month)), n])}
          onClose={() => setSel(null)}
        />
      )}

      <Visual
        title="Reply to finance (draft)"
        sub={useSystem ? "Engineer explanations where saved; system drafts (monthly actual vs budget + work scope) for the rest, marked to be confirmed." : "Engineer explanations only."}
        actions={
          <div className="row" style={{ gap: 10 }}>
          <label className="row small" style={{ gap: 6, fontWeight: 600 }}>
            <input type="checkbox" checked={useSystem} onChange={(e) => setUseSystem(e.target.checked)} /> Fill gaps with system drafts
          </label>
          <button
            type="button"
            className="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(reply);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Copied ✓" : "Copy reply"}
          </button>
          </div>
        }
      >
        <textarea className="va-reply" readOnly value={reply} rows={Math.min(30, reply.split("\n").length + 1)} onFocus={(e) => e.currentTarget.select()} />
      </Visual>
    </>
  );
}

/* ------------------------------------------------------------ explain panel */

function ExplainPanel({
  row,
  month,
  year,
  items,
  comments,
  note,
  draft,
  onSaved,
  onClose,
}: {
  draft: VarianceDraft;
  row: { id: number; code: string; name: string; engineer: string; ytdVar: number; ytdB: number; ytdA: number; mtdVar: number; fyB: number };
  month: number;
  year: number;
  items: AItem[];
  comments: AComment[];
  note?: ANote;
  onSaved: (n: ANote) => void;
  onClose: () => void;
}) {
  const [f, setF] = useState({
    reason: note?.reason ?? "",
    explanation: note?.explanation ?? "",
    expected: note?.expected ?? "",
    impact: note?.impact ?? "",
    impact_note: note?.impact_note ?? "",
  });
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const mon = MONTHS[month - 1];

  const planned = items
    .map((it) => {
      const ms = plannedMonths(it.planned_month);
      const due = ms.filter((m) => m <= month);
      return { ...it, ms, due, seen: mentions(it.description, comments) };
    })
    .sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0));
  const dueItems = planned.filter((p) => p.due.length);
  const notDue = planned.filter((p) => p.ms.length && !p.due.length);
  const unknown = planned.filter((p) => !p.ms.length);
  const dueBudget = dueItems.reduce((s, p) => {
    const share = p.ms.length ? p.due.length / p.ms.length : 1;
    return s + (p.budget ?? 0) * share;
  }, 0);

  const save = () =>
    start(async () => {
      const r = await saveVarianceNote(row.id, year, month, f);
      if (r?.error) setMsg({ error: r.error });
      else {
        setMsg({ ok: r?.ok ?? "Saved." });
        onSaved({ line_id: row.id, month, ...f, updated_at: r?.updated_at ?? "" });
      }
    });

  const insertCandidates = () => {
    const lines = dueItems
      .filter((p) => !p.seen.length)
      .slice(0, 6)
      .map((p) => `- ${p.description} (planned ${p.planned_month || "–"}, budget RM${n0(p.budget)})`);
    if (lines.length) setF((x) => ({ ...x, explanation: (x.explanation ? x.explanation + "\n" : "") + lines.join("\n") }));
  };

  return (
    <section className="pbi-visual va-panel">
      <header>
        <div>
          <h3>{row.code} · {rideName(row.name)} — explain the {mon} variance</h3>
          <p>{row.engineer ? `Engineer in charge: ${row.engineer} · ` : ""}YTD {row.ytdVar < 0 ? "below" : "above"} budget by RM {n0(Math.abs(row.ytdVar))} ({row.ytdB ? pct(row.ytdVar / row.ytdB) : "–"}) · {mon} MTD {signed(row.mtdVar)}</p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Link className="btn" href={`/rides/${row.code}?year=${year}`}>Open ride page</Link>
          <button type="button" onClick={onClose}>Close ✕</button>
        </div>
      </header>

      <div className="va-split">
        <div className="va-facts">
          <div className="section-title">Work scope planned up to {mon} ({dueItems.length} line{dueItems.length === 1 ? "" : "s"}, ≈ RM {n0(dueBudget)})</div>
          {dueItems.length ? (
            <ul className="va-items">
              {dueItems.map((p, i) => (
                <li key={i}>
                  <span className="d">
                    <b>{p.description}</b>
                    <small>{[p.type, `planned ${p.planned_month || "–"}`].filter(Boolean).join(" · ")}</small>
                  </span>
                  <span className="a">{p.budget === null ? "–" : n0(p.budget)}</span>
                  <span className={p.seen.length ? "s seen" : "s"}>
                    {p.seen.length ? `Mentioned in ${p.seen.map((m) => MONTHS[m - 1]).join(", ")} notes` : "No sign in notes — check if done"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">No work-scope lines are planned up to {mon}.</p>
          )}
          {(notDue.length > 0 || unknown.length > 0) && (
            <p className="muted small">
              {notDue.length ? `${notDue.length} line(s) planned after ${mon}. ` : ""}
              {unknown.length ? `${unknown.length} line(s) have no planned month.` : ""}
            </p>
          )}
          <p className="small muted" style={{ marginTop: 6 }}>
            “Mentioned in notes” is a word match against this ride&apos;s monthly commentary. It&apos;s a hint, not proof the work was done.
          </p>
          {comments.length > 0 && (
            <details className="va-notes">
              <summary>Monthly commentary Jan–{mon} ({comments.length})</summary>
              {comments.map((c) => (
                <div key={c.month}>
                  <b>{MONTHS[c.month - 1]}</b>
                  <p>{c.text}</p>
                </div>
              ))}
            </details>
          )}
        </div>

        <div className="va-form">
          <div className="va-draft">
            <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
              <b>System draft</b>
              <button
                type="button"
                onClick={() =>
                  setF((x) => ({
                    ...x,
                    reason: x.reason || draft.reason,
                    explanation: draft.text.split("\n").slice(1).join("\n"),
                  }))
                }
              >
                Use this draft ↓
              </button>
            </div>
            <p className="small muted" style={{ margin: "2px 0 6px" }}>From monthly actual vs budget and the work scope. Suggested reason: <b>{draft.reason || "–"}</b></p>
            <pre>{draft.text}</pre>
          </div>
          <label className="pbi-fcard">
            <span>Main reason</span>
            <select value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}>
              <option value="">Choose…</option>
              {REASONS.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <label className="pbi-fcard">
            <span>
              Explanation (what was budgeted, what happened)
              {dueItems.some((p) => !p.seen.length) && (
                <button type="button" className="link" style={{ float: "right", fontSize: 12 }} onClick={insertCandidates}>+ Insert planned works not seen in notes</button>
              )}
            </span>
            <textarea rows={6} value={f.explanation} onChange={(e) => setF({ ...f, explanation: e.target.value })} placeholder="e.g. Gearbox overhaul (RM900k) planned Jun – vendor quotation still under evaluation; PO expected Dec." />
          </label>
          <label className="pbi-fcard">
            <span>Expected completion</span>
            <input type="text" list="va-when" value={f.expected} onChange={(e) => setF({ ...f, expected: e.target.value })} placeholder="e.g. Dec 2026, Q1 2027" />
            <datalist id="va-when">
              {["Dec 2026", "Jan 2027", "Feb 2027", "Mar 2027", "Q1 2027", "Q2 2027", "H2 2027", "Completed", "Not required"].map((x) => <option key={x} value={x} />)}
            </datalist>
          </label>
          <label className="pbi-fcard">
            <span>Impact on maintenance, reliability or safety</span>
            <select value={f.impact} onChange={(e) => setF({ ...f, impact: e.target.value })}>
              <option value="">Choose…</option>
              {IMPACTS.map((r) => <option key={r}>{r}</option>)}
            </select>
            {f.impact && !f.impact.startsWith("No impact") && (
              <textarea rows={2} value={f.impact_note} onChange={(e) => setF({ ...f, impact_note: e.target.value })} placeholder="What is the risk and how is it controlled?" />
            )}
          </label>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="primary" onClick={save} disabled={pending}>{pending ? "Saving…" : `Save ${row.code} explanation`}</button>
            {msg?.ok && <span className="va-ok">✓ {msg.ok}</span>}
            {msg?.error && <span className="neg">{msg.error}</span>}
            {note?.updated_at && !msg && <span className="small muted">Last saved {note.updated_at}</span>}
          </div>
        </div>
      </div>
    </section>
  );
}
