"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deletePRLine, savePRLine } from "@/app/actions";

type Ride = { id: number; code: string; name: string; fyBudget: number; ytdActual: number };
type Row = {
  id: number;
  line_id: number;
  code: string;
  material_no: string;
  description: string;
  qty: number | null;
  uom: string;
  stock_bal: string;
  unit_cost: number | null;
  pr_number: string;
  remark: string;
};
type Draft = { material_no: string; description: string; qty: string; uom: string; stock_bal: string; unit_cost: string; pr_number: string; remark: string };

const EMPTY: Draft = { material_no: "", description: "", qty: "", uom: "Unit(s)", stock_bal: "-", unit_cost: "", pr_number: "", remark: "" };
const UOMS = ["Unit(s)", "Set(s)", "Lot", "Pc(s)", "Pair(s)", "Box", "Roll", "Litre", "Meter", "Kg"];
const money = new Intl.NumberFormat("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 0 });
const qtyFmt = new Intl.NumberFormat("en-MY", { maximumFractionDigits: 3 });
const toNum = (s: string) => {
  const n = Number(String(s).replace(/[,\sRM]/gi, ""));
  return s.trim() && isFinite(n) ? n : null;
};
const ST: Record<string, string> = { Approved: "ok", Pending: "pend", Rejected: "bad", Cancelled: "off" };

export default function PRForm({
  year,
  years,
  rides,
  ride,
  rows: initial,
  status,
}: {
  year: number;
  years: number[];
  rides: Ride[];
  ride: Ride | null; // null = all rides
  rows: Row[];
  status: Record<string, { status: string; po_number: string }>;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(initial);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [d, setD] = useState<Draft>(EMPTY);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  const total = (r: { qty: number | null; unit_cost: number | null }) => (r.qty !== null && r.unit_cost !== null ? r.qty * r.unit_cost : null);
  const grand = rows.reduce((s, r) => s + (total(r) ?? 0), 0);
  const draftTotal = toNum(d.qty) !== null && toNum(d.unit_cost) !== null ? toNum(d.qty)! * toNum(d.unit_cost)! : null;

  const begin = (r: Row | null) => {
    setEditing(r ? r.id : "new");
    setD(
      r
        ? {
            material_no: r.material_no,
            description: r.description,
            qty: r.qty === null ? "" : String(r.qty),
            uom: r.uom,
            stock_bal: r.stock_bal,
            unit_cost: r.unit_cost === null ? "" : String(r.unit_cost),
            pr_number: r.pr_number,
            remark: r.remark,
          }
        : { ...EMPTY, pr_number: rows.length ? rows[rows.length - 1].pr_number : "" },
    );
    setConfirmDel(null);
    setMsg(null);
  };

  const save = () => {
    if (!ride) return;
    start(async () => {
      const res = await savePRLine(ride.id, year, editing === "new" ? null : (editing as number), d);
      if (res?.error || !res?.item) return setMsg({ error: res?.error ?? "Couldn't save." });
      const it: Row = {
        id: res.item.id,
        line_id: ride.id,
        code: ride.code,
        material_no: d.material_no.trim(),
        description: d.description.trim(),
        qty: res.item.qty,
        uom: d.uom.trim(),
        stock_bal: d.stock_bal.trim(),
        unit_cost: res.item.unit_cost,
        pr_number: d.pr_number.trim().toUpperCase(),
        remark: d.remark.trim(),
      };
      setRows((rs) => (editing === "new" ? [...rs, it] : rs.map((r) => (r.id === it.id ? it : r))));
      setEditing(null);
      setMsg({ ok: `Item saved${it.pr_number ? ` under ${it.pr_number}` : ""}.` });
    });
  };
  const remove = (r: Row) =>
    start(async () => {
      const res = await deletePRLine(r.line_id, r.id);
      if (res?.error) return setMsg({ error: res.error });
      setRows((rs) => rs.filter((x) => x.id !== r.id));
      setConfirmDel(null);
      setMsg({ ok: "Item deleted." });
    });
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement)) save();
    if (e.key === "Escape") setEditing(null);
  };

  const prStatus = (r: Row) => (r.pr_number ? status[`${r.line_id}|${r.pr_number.toUpperCase()}`] : undefined);
  const prCount = new Set(rows.map((r) => r.pr_number).filter(Boolean)).size;

  const editRow = (no: number) => (
    <tr className="prf-edit" key="edit">
      <td className="no">{no}</td>
      {!ride && <td />}
      <td data-label="Material No."><input autoFocus value={d.material_no} onChange={(e) => setD({ ...d, material_no: e.target.value })} onKeyDown={onKey} placeholder="e.g. 4319000327" /></td>
      <td data-label="Description"><input value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} onKeyDown={onKey} placeholder="e.g. FILTER, REPLACEMENT ELEMENT" /></td>
      <td data-label="Qty"><input inputMode="decimal" value={d.qty} onChange={(e) => setD({ ...d, qty: e.target.value })} onKeyDown={onKey} className="r" /></td>
      <td data-label="Unit of MSE">
        <input list="prf-uom" value={d.uom} onChange={(e) => setD({ ...d, uom: e.target.value })} onKeyDown={onKey} />
      </td>
      <td data-label="Stock Bal"><input value={d.stock_bal} onChange={(e) => setD({ ...d, stock_bal: e.target.value })} onKeyDown={onKey} className="c" /></td>
      <td data-label="Est. cost / unit (RM)"><input inputMode="decimal" value={d.unit_cost} onChange={(e) => setD({ ...d, unit_cost: e.target.value })} onKeyDown={onKey} className="r" placeholder="0.00" /></td>
      <td data-label="Total amount" className="num"><b>{draftTotal === null ? "–" : `RM ${money.format(draftTotal)}`}</b></td>
      <td data-label="PR No."><input value={d.pr_number} onChange={(e) => setD({ ...d, pr_number: e.target.value })} onKeyDown={onKey} placeholder="PR1190603" className="c" /></td>
      <td data-label="Remark / Justification"><textarea rows={2} value={d.remark} onChange={(e) => setD({ ...d, remark: e.target.value })} placeholder="Why it is needed, where it is used, spare or first-time purchase…" /></td>
      <td className="act">
        <button type="button" className="primary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={() => setEditing(null)} disabled={pending}>Cancel</button>
      </td>
    </tr>
  );

  return (
    <>
      <div className="pbi-titlebar" style={{ paddingTop: 18 }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="pbi-title">Purchase request</h1>
          <p className="pbi-subtitle">Material and service requests by ride · FY{year} · totals calculate from Qty × Estimated cost / unit</p>
        </div>
        <div className="row no-print" style={{ gap: 8 }}>
          <div className="pbi-yeartabs">
            {years.map((y) => (
              <Link key={y} href={`/pr?year=${y}${ride ? `&ride=${ride.code}` : ""}`} className={y === year ? "on" : ""}>FY{y}</Link>
            ))}
          </div>
          <button type="button" onClick={() => window.print()}>Print</button>
        </div>
      </div>

      <div className="prf-ride">
        <label>
          <b>RIDE</b>
          <span>:</span>
          <select
            className="no-print"
            value={ride?.code ?? "ALL"}
            onChange={(e) => router.push(`/pr?year=${year}${e.target.value === "ALL" ? "&ride=ALL" : `&ride=${e.target.value}`}`)}
            aria-label="Ride"
          >
            <option value="ALL">All rides</option>
            {rides.map((r) => <option key={r.code} value={r.code}>{r.code} · {r.name.match(/\(([^)]+)\)/)?.[1] ?? r.name}</option>)}
          </select>
          <span className="print-only"><b>{ride ? ride.code : "All rides"}</b></span>
        </label>
        {ride && (
          <div className="prf-facts">
            <span>FY{year} budget <b>RM {nf0.format(ride.fyBudget)}</b></span>
            <span>YTD actual <b>RM {nf0.format(ride.ytdActual)}</b></span>
            <span>Requested here <b>RM {money.format(grand)}</b></span>
            <Link href={`/rides/${ride.code}?year=${year}`} className="no-print">Open {ride.code} ride page →</Link>
          </div>
        )}
      </div>

      {msg?.ok && <div className="alert ok no-print" style={{ margin: 0 }}>{msg.ok}</div>}
      {msg?.error && <div className="alert err no-print" style={{ margin: 0 }}>{msg.error}</div>}

      <section className="pbi-visual prf">
        <header className="no-print">
          <div>
            <h3>{ride ? `${ride.code} — purchase request items` : "All rides — purchase request items"}</h3>
            <p>
              {rows.length} item{rows.length === 1 ? "" : "s"} · {prCount} PR{prCount === 1 ? "" : "s"} · total RM {money.format(grand)}
              {!ride && " · pick a ride above to add items"}
            </p>
          </div>
          {ride && <button type="button" className="primary" onClick={() => begin(null)} disabled={editing !== null}>+ Add item</button>}
        </header>
        <datalist id="prf-uom">{UOMS.map((u) => <option key={u} value={u} />)}</datalist>
        <div className="prf-wrap">
          <table className="prf-table">
            <thead>
              <tr>
                <th className="no">No.</th>
                {!ride && <th>Ride</th>}
                <th>Material No.</th>
                <th className="desc">Description</th>
                <th className="c">Qty</th>
                <th className="c">Unit of MSE</th>
                <th className="c">Stock Bal</th>
                <th className="c money">Estimated cost / unit</th>
                <th className="c money">Total amount</th>
                <th className="c prno">PR No.</th>
                <th className="rem">Remark / Justification</th>
                <th className="act no-print" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                if (editing === r.id) return editRow(i + 1);
                const t = total(r);
                const st = prStatus(r);
                return (
                  <tr key={r.id}>
                    <td className="no">{i + 1}</td>
                    {!ride && <td data-label="Ride"><Link href={`/pr?year=${year}&ride=${r.code}`}><b>{r.code}</b></Link></td>}
                    <td data-label="Material No." className="mono">{r.material_no}</td>
                    <td data-label="Description">{r.description}</td>
                    <td data-label="Qty" className="c">{r.qty === null ? "" : qtyFmt.format(r.qty)}</td>
                    <td data-label="Unit of MSE" className="c">{r.uom}</td>
                    <td data-label="Stock Bal" className="c">{r.stock_bal}</td>
                    <td data-label="Est. cost / unit" className="num money">{r.unit_cost === null ? "" : <span className="amt"><span className="rm">RM</span>{money.format(r.unit_cost)}</span>}</td>
                    <td data-label="Total amount" className="num money">{t === null ? "" : <span className="amt"><span className="rm">RM</span>{money.format(t)}</span>}</td>
                    <td data-label="PR No." className="c">
                      <b>{r.pr_number}</b>
                      {st && <div><span className={`pr-st ${ST[st.status] ?? ""}`}>{st.status}</span>{st.po_number && <small className="po">PO {st.po_number}</small>}</div>}
                    </td>
                    <td data-label="Remark / Justification" className="rem">{r.remark}</td>
                    <td className="act no-print">
                      {ride &&
                        (confirmDel === r.id ? (
                          <>
                            <span className="small">Delete?</span>
                            <button type="button" className="danger" onClick={() => remove(r)} disabled={pending}>Yes</button>
                            <button type="button" onClick={() => setConfirmDel(null)}>No</button>
                          </>
                        ) : (
                          <>
                            <button type="button" onClick={() => begin(r)} disabled={editing !== null}>✎ Edit</button>
                            <button type="button" className="link danger-link" onClick={() => setConfirmDel(r.id)} disabled={editing !== null}>Delete</button>
                          </>
                        ))}
                    </td>
                  </tr>
                );
              })}
              {editing === "new" && editRow(rows.length + 1)}
              {Array.from({ length: Math.max(0, 8 - rows.length - (editing === "new" ? 1 : 0)) }).map((_, i) => (
                <tr key={`blank-${i}`} className="blank">
                  <td className="no">{rows.length + (editing === "new" ? 1 : 0) + i + 1}</td>
                  {!ride && <td />}
                  <td /><td /><td /><td /><td /><td /><td /><td /><td />
                  <td className="act no-print" />
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={ride ? 7 : 8} className="r"><b>TOTAL</b></td>
                <td className="num money"><b className="amt"><span className="rm">RM</span>{money.format(grand)}</b></td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          </table>
        </div>
        {!rows.length && ride && editing === null && (
          <p className="small muted no-print" style={{ margin: "8px 0 0" }}>No items yet for {ride.code}. Click <b>+ Add item</b> to start the request.</p>
        )}
      </section>
      <p className="small muted no-print" style={{ margin: 0 }}>
        If a PR number here matches one in the ride&apos;s PR tracker (on the ride page), its status and PO number show under the PR No.
      </p>
    </>
  );
}
