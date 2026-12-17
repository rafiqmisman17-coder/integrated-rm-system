"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { derive } from "@/lib/calc";
import { addDays, weekLabel, weekStart } from "@/lib/week";
import { deleteWeeklyIssue, saveWeeklyIssue } from "@/app/actions";
import { CumulativeChart } from "./PowerDashboard";

type WL = { id: number; code: string; name: string; section: "ride" | "r494"; engineer: string; budget: number[]; actual: (number | null)[] };
type Issue = { id: number; week_start: string; line_id: number | null; code: string | null; issue: string; support: string; owner: string; due: string; status: string; closed_week: string | null };
type Draft = { line_id: string; issue: string; support: string; owner: string; due: string; status: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nf0 = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
const n0 = (v: number) => nf0.format(Math.round(v));
const rmM = (v: number) => {
  const a = Math.abs(v);
  return a >= 1e6 ? `RM${(a / 1e6).toFixed(2)}m` : a >= 1e3 ? `RM${Math.round(a / 1e3)}k` : `RM${Math.round(a)}`;
};
const pct = (v: number) => `${Math.round(v * 100)}%`;
const rideName = (n: string) => n.match(/\(([^)]+)\)/)?.[1] ?? n;
const sum = (a: (number | null)[]) => a.reduce<number>((s, v) => s + (v ?? 0), 0);
const EMPTY: Draft = { line_id: "", issue: "", support: "", owner: "", due: "", status: "Open" };
const STC: Record<string, string> = { Open: "bad", "In progress": "pend", Closed: "ok" };

export default function WeeklyTracking({
  year,
  rpt,
  week,
  today,
  lines,
  issues: initial,
}: {
  year: number;
  rpt: number;
  week: string;
  today: string;
  lines: WL[];
  issues: Issue[];
}) {
  const wk = weekLabel(week);
  const thisWeek = weekStart(today);
  const [issues, setIssues] = useState<Issue[]>(initial);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [d, setD] = useState<Draft>(EMPTY);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const [present, setPresent] = useState(false);
  const [slide, setSlide] = useState(0);
  const [busy, setBusy] = useState(false);

  /* ---------- budget snapshot (automatic) ---------- */
  const S = useMemo(() => {
    const rows = lines.map((l) => ({ ...l, ...derive(l.budget, l.actual, rpt) }));
    const rides = rows.filter((r) => r.section === "ride");
    const all = rows;
    const tot = (rs: typeof rows) => ({
      fy: rs.reduce((s, r) => s + r.fyBudget, 0),
      plan: rs.reduce((s, r) => s + r.ytdPlan, 0),
      act: rs.reduce((s, r) => s + r.ytdActual, 0),
      mtdB: rs.reduce((s, r) => s + r.budget[rpt - 1], 0),
      mtdA: rs.reduce((s, r) => s + (r.actual[rpt - 1] ?? 0), 0),
    });
    const R = tot(rides), A = tot(all);
    const withVar = rides.filter((r) => r.fyBudget > 0).map((r) => ({ ...r, v: r.ytdActual - r.ytdPlan }));
    const under = [...withVar].sort((a, b) => a.v - b.v).filter((r) => r.v < 0).slice(0, 5);
    const over = [...withVar].sort((a, b) => b.v - a.v).filter((r) => r.v > 0).slice(0, 5);
    const counts = {
      over: rides.filter((r) => r.status === "Over budget").length,
      above: rides.filter((r) => r.status === "Above plan").length,
      track: rides.filter((r) => r.status === "On track").length,
      low: withVar.filter((r) => r.ytdPlan > 0 && r.ytdActual < r.ytdPlan * 0.5).length,
    };
    const monthB = MONTHS.map((_, i) => all.reduce((s, r) => s + r.budget[i], 0));
    const monthA = MONTHS.map((_, i) => (all.some((r) => r.actual[i] !== null) ? all.reduce((s, r) => s + (r.actual[i] ?? 0), 0) : null));
    return { R, A, under, over, counts, monthB, monthA, rideCount: rides.length };
  }, [lines, rpt]);

  const open = issues.filter((i) => i.status !== "Closed");
  const closedNow = issues.filter((i) => i.status === "Closed");
  const lineCode = (id: string) => lines.find((l) => String(l.id) === id)?.code ?? null;
  const headline = `YTD ${MONTHS[rpt - 1]}'${String(year).slice(2)} R&M ${rmM(S.A.act)} vs budget ${rmM(S.A.plan)} — ${rmM(S.A.act - S.A.plan)} ${S.A.act < S.A.plan ? "below" : "above"} budget (${pct((S.A.act - S.A.plan) / (S.A.plan || 1))}).`;

  /* ---------- support items ---------- */
  const begin = (i: Issue | null) => {
    setEditing(i ? i.id : "new");
    setD(i ? { line_id: i.line_id ? String(i.line_id) : "", issue: i.issue, support: i.support, owner: i.owner, due: i.due, status: i.status } : EMPTY);
    setConfirmDel(null);
    setMsg(null);
  };
  const save = () =>
    start(async () => {
      const res = await saveWeeklyIssue(editing === "new" ? null : (editing as number), week, d);
      if (res?.error || !res?.id) return setMsg({ error: res?.error ?? "Couldn't save." });
      const it: Issue = {
        id: res.id,
        week_start: editing === "new" ? week : issues.find((x) => x.id === editing)?.week_start ?? week,
        line_id: d.line_id ? Number(d.line_id) : null,
        code: lineCode(d.line_id),
        issue: d.issue.trim(),
        support: d.support.trim(),
        owner: d.owner.trim(),
        due: d.due.trim(),
        status: d.status,
        closed_week: res.closed_week ?? null,
      };
      setIssues((xs) => (editing === "new" ? [...xs, it] : xs.map((x) => (x.id === it.id ? it : x))));
      setEditing(null);
      setMsg({ ok: "Saved." });
    });
  const remove = (id: number) =>
    start(async () => {
      await deleteWeeklyIssue(id);
      setIssues((xs) => xs.filter((x) => x.id !== id));
      setConfirmDel(null);
    });

  /* ---------- present mode ---------- */
  useEffect(() => {
    document.body.classList.toggle("presenting", present);
    if (!present) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPresent(false);
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") setSlide((s) => Math.min(3, s + 1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("presenting");
    };
  }, [present]);

  /* ---------- PowerPoint export ---------- */
  const exportPptx = async () => {
    setBusy(true);
    try {
      const PptxGenJS = (await import("pptxgenjs")).default;
      const p = new PptxGenJS();
      type Slide = ReturnType<typeof p.addSlide>;
      p.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 in
      p.title = `R&M weekly update ${wk.full}`;
      const DARK = "252423", YEL = "F2C811", GREY = "605E5C", BLUE = "257DE0", ORANGE = "F47230";
      const header = (s: Slide, title: string) => {
        s.background = { color: "FFFFFF" };
        s.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.75, fill: { color: DARK } });
        s.addShape(p.ShapeType.rect, { x: 0, y: 0.75, w: 13.33, h: 0.06, fill: { color: YEL } });
        s.addText(title, { x: 0.4, y: 0.1, w: 9, h: 0.55, fontFace: "Segoe UI", fontSize: 22, color: "FFFFFF", bold: true });
        s.addText(`GSW Technical · ${wk.full}`, { x: 8.4, y: 0.1, w: 4.6, h: 0.55, fontFace: "Segoe UI", fontSize: 12, color: "C8C6C4", align: "right" });
      };
      const kpi = (s: Slide, x: number, y: number, label: string, value: string, note: string, color = DARK) => {
        s.addShape(p.ShapeType.rect, { x, y, w: 2.95, h: 1.35, fill: { color: "F3F2F1" }, line: { color: "E1DFDD" } });
        s.addText(label, { x: x + 0.15, y: y + 0.08, w: 2.7, h: 0.3, fontSize: 11, color: GREY, fontFace: "Segoe UI" });
        s.addText(value, { x: x + 0.15, y: y + 0.38, w: 2.7, h: 0.55, fontSize: 24, bold: true, color, fontFace: "Segoe UI" });
        s.addText(note, { x: x + 0.15, y: y + 0.95, w: 2.7, h: 0.3, fontSize: 10, color: GREY, fontFace: "Segoe UI" });
      };

      // 1 — title
      const s1 = p.addSlide();
      s1.background = { color: DARK };
      s1.addShape(p.ShapeType.rect, { x: 0.6, y: 3.55, w: 1.2, h: 0.08, fill: { color: YEL } });
      s1.addText("R&M Weekly Update", { x: 0.6, y: 2.0, w: 12, h: 1.0, fontSize: 40, color: "FFFFFF", fontFace: "Segoe UI Light" });
      s1.addText(wk.full, { x: 0.6, y: 2.95, w: 12, h: 0.55, fontSize: 22, color: YEL, fontFace: "Segoe UI" });
      s1.addText(`GSW Technical · cost centre 494 · budget data YTD through ${MONTHS[rpt - 1]} ${year}`, { x: 0.6, y: 3.85, w: 12, h: 0.4, fontSize: 14, color: "C8C6C4", fontFace: "Segoe UI" });

      // 2 — budget snapshot
      const s2 = p.addSlide();
      header(s2, "Budget snapshot");
      s2.addText(headline, { x: 0.4, y: 0.95, w: 12.5, h: 0.45, fontSize: 15, bold: true, color: DARK, fontFace: "Segoe UI" });
      kpi(s2, 0.4, 1.5, `YTD ${MONTHS[rpt - 1]} actual (all R&M)`, rmM(S.A.act), `Budget ${rmM(S.A.plan)}`);
      kpi(s2, 3.55, 1.5, "YTD vs budget", `${S.A.act - S.A.plan < 0 ? "−" : "+"}${rmM(S.A.act - S.A.plan)}`, pct((S.A.act - S.A.plan) / (S.A.plan || 1)) + " vs budget", S.A.act > S.A.plan ? "A4262C" : BLUE);
      kpi(s2, 6.7, 1.5, `${MONTHS[rpt - 1]} (latest month)`, rmM(S.A.mtdA), `Budget ${rmM(S.A.mtdB)} · ${S.A.mtdA - S.A.mtdB < 0 ? "−" : "+"}${rmM(S.A.mtdA - S.A.mtdB)}`);
      kpi(s2, 9.85, 1.5, "Rides by status", `${S.counts.over} over`, `${S.counts.above} above plan · ${S.counts.track} on track · ${S.counts.low} under 50% of plan`);
      let cb = 0, ca = 0;
      const cumB = S.monthB.map((v) => (cb += v));
      const lastA = S.monthA.reduce<number>((m, v, i) => (v !== null && i < rpt ? i + 1 : m), 0);
      const cumA = S.monthA.slice(0, lastA).map((v) => (ca += v ?? 0));
      s2.addChart(
        p.ChartType.line,
        [
          { name: "Cumulative budget", labels: MONTHS, values: cumB.map((v) => Math.round(v / 1000)) },
          { name: "Cumulative actual", labels: MONTHS, values: [...cumA.map((v) => Math.round(v / 1000)), ...Array(12 - lastA).fill(null)] },
        ],
        {
          x: 0.4, y: 3.05, w: 12.5, h: 4.2, chartColors: [ORANGE, BLUE], lineSize: 2, lineDataSymbol: "none",
          showLegend: true, legendPos: "t", legendFontSize: 11, catAxisLabelFontSize: 11, valAxisLabelFontSize: 10,
          valAxisTitle: "RM '000", valAxisLabelFormatCode: "#,##0", showValAxisTitle: true, valAxisTitleFontSize: 10, valGridLine: { color: "E7E7E7", size: 1 },
        },
      );

      // 3 — drivers
      const s3 = p.addSlide();
      header(s3, "Main variance drivers (YTD vs budget)");
      const tableRows = (title: string, rs: typeof S.under) => [
        [{ text: title, options: { bold: true, color: "FFFFFF", fill: { color: DARK } } }, { text: "Engineer", options: { bold: true, color: "FFFFFF", fill: { color: DARK } } }, { text: "YTD budget", options: { bold: true, color: "FFFFFF", fill: { color: DARK }, align: "right" as const } }, { text: "YTD actual", options: { bold: true, color: "FFFFFF", fill: { color: DARK }, align: "right" as const } }, { text: "Variance", options: { bold: true, color: "FFFFFF", fill: { color: DARK }, align: "right" as const } }],
        ...(rs.length ? rs : []).map((r) => [
          { text: `${r.code} · ${rideName(r.name)}` },
          { text: r.engineer || "" },
          { text: n0(r.ytdPlan), options: { align: "right" as const } },
          { text: n0(r.ytdActual), options: { align: "right" as const } },
          { text: `${r.v > 0 ? "+" : "−"}${n0(Math.abs(r.v))}`, options: { align: "right" as const, bold: true, color: r.v > 0 ? "A4262C" : "1B64BE" } },
        ]),
      ];
      const opts = { fontFace: "Segoe UI", fontSize: 11, border: { type: "solid" as const, color: "C8C6C4", pt: 0.5 }, colW: [3.9, 3.3, 1.75, 1.75, 1.8] };
      s3.addTable(tableRows("Most below budget", S.under), { x: 0.4, y: 1.05, w: 12.5, ...opts });
      if (S.over.length) s3.addTable(tableRows("Above budget", S.over), { x: 0.4, y: 1.05 + 0.37 * (S.under.length + 1) + 0.4, w: 12.5, ...opts });

      // 4 — support needed
      const s4 = p.addSlide();
      header(s4, "Support needed from management");
      const list = [...open, ...closedNow];
      if (!list.length) s4.addText("No open items this week.", { x: 0.4, y: 1.2, w: 12, h: 0.5, fontSize: 16, color: GREY, fontFace: "Segoe UI" });
      else
        s4.addTable(
          [
            ["No", "Ride", "Issue", "Support needed", "Owner", "Due", "Status"].map((t) => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: DARK } } })),
            ...list.map((i, k) => [
              { text: String(k + 1) },
              { text: i.code ?? "General" },
              { text: i.issue + (i.week_start < week ? `  (since ${weekLabel(i.week_start).short})` : "") },
              { text: i.support },
              { text: i.owner },
              { text: i.due },
              { text: i.status, options: { bold: true, color: i.status === "Closed" ? "0B6A0B" : i.status === "Open" ? "A4262C" : "7A5A00" } },
            ]),
          ],
          { x: 0.4, y: 1.05, w: 12.5, fontFace: "Segoe UI", fontSize: 11, border: { type: "solid", color: "C8C6C4", pt: 0.5 }, colW: [0.5, 1.0, 3.9, 3.6, 1.4, 1.0, 1.1], autoPage: true, autoPageRepeatHeader: true },
        );

      await p.writeFile({ fileName: `RM_Weekly_${wk.year}_Wk${String(wk.no).padStart(2, "0")}.pptx` });
    } finally {
      setBusy(false);
    }
  };

  /* ---------- pieces used in both page and present mode ---------- */
  const Snapshot = (
    <>
      <div className="wk-headline">{headline}</div>
      <div className="pbi-cards">
        <div className="pbi-card accent"><span>YTD {MONTHS[rpt - 1]} actual · all R&amp;M</span><b>{rmM(S.A.act)}</b><em>Budget {rmM(S.A.plan)}</em></div>
        <div className="pbi-card"><span>YTD vs budget</span><b className={S.A.act > S.A.plan ? "bad" : ""}>{S.A.act - S.A.plan < 0 ? "−" : "+"}{rmM(S.A.act - S.A.plan)}</b><em>{pct((S.A.act - S.A.plan) / (S.A.plan || 1))} vs budget · rides only {S.R.act - S.R.plan < 0 ? "−" : "+"}{rmM(S.R.act - S.R.plan)}</em></div>
        <div className="pbi-card"><span>{MONTHS[rpt - 1]} (latest month)</span><b>{rmM(S.A.mtdA)}</b><em>Budget {rmM(S.A.mtdB)} · {S.A.mtdA - S.A.mtdB < 0 ? "−" : "+"}{rmM(S.A.mtdA - S.A.mtdB)}</em></div>
        <div className="pbi-card"><span>Full-year budget · rides</span><b>{rmM(S.R.fy)}</b><em>{rmM(S.R.fy - S.R.act)} unspent · {12 - rpt} month{12 - rpt === 1 ? "" : "s"} left</em></div>
        <div className="pbi-card"><span>Rides by status ({S.rideCount})</span><b className={S.counts.over ? "bad" : ""}>{S.counts.over} over</b><em>{S.counts.above} above plan · {S.counts.track} on track · {S.counts.low} under 50% of plan</em></div>
      </div>
    </>
  );
  const Drivers = (
    <div className="wk-drivers">
      {[["Most below budget (YTD)", S.under], ["Above budget (YTD)", S.over]].map(([t, rs]) => (
        <div key={t as string}>
          <div className="section-title">{t as string}</div>
          {(rs as typeof S.under).length ? (
            <table className="wk-table">
              <tbody>
                {(rs as typeof S.under).map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/rides/${r.code}?year=${year}`}><b>{r.code}</b></Link> {rideName(r.name)}</td>
                    <td className="eng">{r.engineer}</td>
                    <td className={`num ${r.v > 0 ? "neg" : "under"}`}><b>{r.v > 0 ? "+" : "−"}{rmM(r.v)}</b></td>
                    <td className="num muted">{n0(r.ytdActual)} / {n0(r.ytdPlan)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted small">None.</p>
          )}
        </div>
      ))}
    </div>
  );
  const SupportView = (
    <table className="wk-table wk-support">
      <thead><tr><th>No</th><th>Ride</th><th>Issue</th><th>Support needed</th><th>Owner</th><th>Due</th><th>Status</th></tr></thead>
      <tbody>
        {[...open, ...closedNow].map((i, k) => (
          <tr key={i.id}>
            <td>{k + 1}</td>
            <td><b>{i.code ?? "General"}</b></td>
            <td>{i.issue}{i.week_start < week && <small className="since"> since {weekLabel(i.week_start).short}</small>}</td>
            <td>{i.support}</td>
            <td>{i.owner}</td>
            <td>{i.due}</td>
            <td><span className={`pr-st ${STC[i.status] === "ok" ? "ok" : STC[i.status] === "pend" ? "pend" : "bad"}`}>{i.status}</span></td>
          </tr>
        ))}
        {!open.length && !closedNow.length && <tr><td colSpan={7} className="pr-empty">No items this week.</td></tr>}
      </tbody>
    </table>
  );

  if (present) {
    const slides = [
      <div key="t" className="pz-title"><span className="bar" /><h1>R&amp;M Weekly Update</h1><h2>{wk.full}</h2><p>GSW Technical · cost centre 494 · budget data YTD through {MONTHS[rpt - 1]} {year}</p></div>,
      <div key="b"><h3>Budget snapshot</h3>{Snapshot}<div className="pbi-visual" style={{ marginTop: 12 }}><CumulativeChart budget={S.monthB} actual={S.monthA} rpt={rpt} /></div></div>,
      <div key="d"><h3>Main variance drivers</h3>{Drivers}</div>,
      <div key="s"><h3>Support needed from management</h3>{SupportView}</div>,
    ];
    return (
      <div className="pz">
        <div className="pz-bar">
          <b>R&amp;M Weekly · {wk.full}</b>
          <span>{slide + 1} / {slides.length}</span>
          <button type="button" onClick={() => setSlide((s) => Math.max(0, s - 1))} disabled={slide === 0}>◀</button>
          <button type="button" onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))} disabled={slide === slides.length - 1}>▶</button>
          <button type="button" onClick={() => setPresent(false)}>Exit ✕</button>
        </div>
        <div className="pz-slide">{slides[slide]}</div>
      </div>
    );
  }

  /* ---------- page ---------- */
  const editRow = (no: number) => (
    <tr className="pr-edit" key="edit">
      <td>{no}</td>
      <td>
        <select value={d.line_id} onChange={(e) => setD({ ...d, line_id: e.target.value })} aria-label="Ride">
          <option value="">General</option>
          {lines.map((l) => <option key={l.id} value={l.id}>{l.code}</option>)}
        </select>
      </td>
      <td><textarea autoFocus rows={2} value={d.issue} onChange={(e) => setD({ ...d, issue: e.target.value })} placeholder="e.g. Gearbox overhaul on hold – vendor quotation expired" aria-label="Issue" /></td>
      <td><textarea rows={2} value={d.support} onChange={(e) => setD({ ...d, support: e.target.value })} placeholder="e.g. Approval to re-quote; expedite PO" aria-label="Support needed" /></td>
      <td><input value={d.owner} onChange={(e) => setD({ ...d, owner: e.target.value })} placeholder="Who" aria-label="Owner" /></td>
      <td><input value={d.due} onChange={(e) => setD({ ...d, due: e.target.value })} placeholder="e.g. 24 Dec" aria-label="Due" /></td>
      <td>
        <select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value })} aria-label="Status">
          {["Open", "In progress", "Closed"].map((s) => <option key={s}>{s}</option>)}
        </select>
      </td>
      <td className="act">
        <button type="button" className="primary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={() => setEditing(null)} disabled={pending}>Cancel</button>
      </td>
    </tr>
  );

  return (
    <>
      <div className="wk-nav">
        <Link className="btn" href={`/actuals?year=${year}&view=week&week=${addDays(week, -7)}`}>◀ Previous</Link>
        <div className="wk-label">
          <b>{wk.short}</b>
          <span>{wk.range} · Sat–Fri</span>
          {week === thisWeek && <em>This week</em>}
        </div>
        <Link className="btn" href={`/actuals?year=${year}&view=week&week=${addDays(week, 7)}`}>Next ▶</Link>
        {week !== thisWeek && <Link className="link small" href={`/actuals?year=${year}&view=week`}>Go to this week</Link>}
        <span className="grow" />
        <button type="button" onClick={() => { setSlide(0); setPresent(true); }}>▶ Present</button>
        <button type="button" className="primary" onClick={exportPptx} disabled={busy}>{busy ? "Building slides…" : "Download PowerPoint"}</button>
      </div>

      <section className="pbi-visual">
        <header><div><h3>Budget snapshot</h3><p>Automatic, from monthly actuals and budgets · YTD through {MONTHS[rpt - 1]} {year} (next update after the {MONTHS[rpt % 12]} month-end close)</p></div></header>
        {Snapshot}
        <div className="pbi-grid g-2" style={{ marginTop: 12 }}>
          <div><div className="section-title">Cumulative budget vs actual (all R&amp;M)</div><CumulativeChart budget={S.monthB} actual={S.monthA} rpt={rpt} /></div>
          <div>{Drivers}</div>
        </div>
      </section>

      <section className="pbi-visual pr">
        <header>
          <div>
            <h3>Support needed from management · {wk.short}</h3>
            <p>{open.length} open · {closedNow.length} closed this week · open items carry forward to next week until closed</p>
          </div>
          <button type="button" className="primary" onClick={() => begin(null)} disabled={editing !== null}>+ Add item</button>
        </header>
        {msg?.ok && <div className="alert ok" style={{ margin: "0 0 8px" }}>{msg.ok}</div>}
        {msg?.error && <div className="alert err" style={{ margin: "0 0 8px" }}>{msg.error}</div>}
        <div className="pr-wrap">
          <table className="pr-table wk-edit">
            <thead><tr><th className="no">No</th><th>Ride</th><th>Issue</th><th>Support needed</th><th>Owner</th><th>Due</th><th>Status</th><th className="act" /></tr></thead>
            <tbody>
              {[...open, ...closedNow].map((i, k) =>
                editing === i.id ? (
                  editRow(k + 1)
                ) : (
                  <tr key={i.id}>
                    <td className="no">{k + 1}</td>
                    <td data-label="Ride"><b>{i.code ?? "General"}</b></td>
                    <td data-label="Issue">{i.issue}{i.week_start < week && <small className="since"> since {weekLabel(i.week_start).short}</small>}</td>
                    <td data-label="Support needed">{i.support}</td>
                    <td data-label="Owner">{i.owner}</td>
                    <td data-label="Due">{i.due}</td>
                    <td data-label="Status"><span className={`pr-st ${STC[i.status] ?? ""}`}>{i.status}</span></td>
                    <td className="act">
                      {confirmDel === i.id ? (
                        <>
                          <span className="small">Delete?</span>
                          <button type="button" className="danger" onClick={() => remove(i.id)} disabled={pending}>Yes</button>
                          <button type="button" onClick={() => setConfirmDel(null)}>No</button>
                        </>
                      ) : (
                        <>
                          <button type="button" onClick={() => begin(i)} disabled={editing !== null}>✎ Edit</button>
                          <button type="button" className="link danger-link" onClick={() => setConfirmDel(i.id)} disabled={editing !== null}>Delete</button>
                        </>
                      )}
                    </td>
                  </tr>
                ),
              )}
              {editing === "new" && editRow(open.length + closedNow.length + 1)}
              {!open.length && !closedNow.length && editing !== "new" && (
                <tr><td colSpan={8} className="pr-empty">Nothing raised for {wk.short}. Click <b>+ Add item</b> for anything that needs management support.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
