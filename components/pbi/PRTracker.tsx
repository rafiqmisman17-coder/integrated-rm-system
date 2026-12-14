"use client";

import { useState, useTransition } from "react";
import { deletePR, savePR } from "@/app/actions";
import { PR_STATUSES } from "@/lib/constants";

type PR = { id: number; pr_number: string; title: string; status: string; po_number: string };
const EMPTY = { pr_number: "", title: "", status: "Pending", po_number: "" };
const CLS: Record<string, string> = { Approved: "ok", Pending: "pend", Rejected: "bad", Cancelled: "off" };

export default function PRTracker({ lineId, year, code, initial }: { lineId: number; year: number; code: string; initial: PR[] }) {
  const [rows, setRows] = useState<PR[]>(initial);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [draft, setDraft] = useState(EMPTY);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  const begin = (r: PR | null) => {
    setEditing(r ? r.id : "new");
    setDraft(r ? { pr_number: r.pr_number, title: r.title, status: r.status, po_number: r.po_number } : EMPTY);
    setConfirmDel(null);
    setMsg(null);
  };
  const save = () =>
    start(async () => {
      const res = await savePR(lineId, year, editing === "new" ? null : (editing as number), draft);
      if (res?.error || !res?.item) return setMsg({ error: res?.error ?? "Couldn't save." });
      const it = res.item;
      setRows((rs) => (editing === "new" ? [...rs, it] : rs.map((r) => (r.id === it.id ? it : r))));
      setEditing(null);
      setMsg({ ok: `PR ${it.pr_number || it.title} saved.` });
    });
  const remove = (id: number) =>
    start(async () => {
      const res = await deletePR(lineId, id);
      if (res?.error) return setMsg({ error: res.error });
      setRows((rs) => rs.filter((r) => r.id !== id));
      setConfirmDel(null);
      setMsg({ ok: "PR deleted." });
    });

  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") save();
    if (e.key === "Escape") setEditing(null);
  };

  const editRow = (no: number | string) => (
    <tr className="pr-edit" key="edit">
      <td className="no">{no}</td>
      <td data-label="PR number"><input autoFocus value={draft.pr_number} onChange={(e) => setDraft({ ...draft, pr_number: e.target.value })} onKeyDown={onKey} placeholder="PR number" aria-label="PR number" /></td>
      <td data-label="Title"><input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} onKeyDown={onKey} placeholder="What is being purchased" aria-label="Title" /></td>
      <td data-label="Status">
        <select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value })} aria-label="Status">
          {PR_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </td>
      <td data-label="PO number"><input value={draft.po_number} onChange={(e) => setDraft({ ...draft, po_number: e.target.value })} onKeyDown={onKey} placeholder="PO number" aria-label="PO number" /></td>
      <td className="act">
        <button type="button" className="primary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</button>
        <button type="button" onClick={() => setEditing(null)} disabled={pending}>Cancel</button>
      </td>
    </tr>
  );

  return (
    <section className="pbi-visual pr">
      <header>
        <div>
          <h3>Purchase requests (PR) · {code} · FY{year}</h3>
          <p>
            {rows.length
              ? `${rows.length} PR${rows.length > 1 ? "s" : ""} · ${count("Approved")} approved · ${count("Pending")} pending` +
                (count("Rejected") ? ` · ${count("Rejected")} rejected` : "") +
                (count("Cancelled") ? ` · ${count("Cancelled")} cancelled` : "")
              : "No PRs recorded yet"}
          </p>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <a className="btn" href={`/pr?year=${year}&ride=${code}`}>PR form items →</a>
          <button type="button" className="primary" onClick={() => begin(null)} disabled={editing !== null}>+ Add PR</button>
        </div>
      </header>
      {msg?.ok && <div className="alert ok" style={{ margin: "0 0 8px" }}>{msg.ok}</div>}
      {msg?.error && <div className="alert err" style={{ margin: "0 0 8px" }}>{msg.error}</div>}

      <div className="pr-wrap">
        <table className="pr-table">
          <thead>
            <tr>
              <th className="no">No</th>
              <th>PR number</th>
              <th>Title</th>
              <th>Status</th>
              <th>PO number</th>
              <th className="act" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) =>
              editing === r.id ? (
                editRow(i + 1)
              ) : (
                <tr key={r.id}>
                  <td className="no">{i + 1}</td>
                  <td className="mono" data-label="PR number">{r.pr_number || <span className="muted">–</span>}</td>
                  <td data-label="Title">{r.title}</td>
                  <td data-label="Status"><span className={`pr-st ${CLS[r.status] ?? ""}`}>{r.status}</span></td>
                  <td className="mono" data-label="PO number">{r.po_number || <span className="muted">–</span>}</td>
                  <td className="act">
                    {confirmDel === r.id ? (
                      <>
                        <span className="small">Delete?</span>
                        <button type="button" className="danger" onClick={() => remove(r.id)} disabled={pending}>Yes</button>
                        <button type="button" onClick={() => setConfirmDel(null)}>No</button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => begin(r)} disabled={editing !== null}>✎ Edit</button>
                        <button type="button" className="link danger-link" onClick={() => setConfirmDel(r.id)} disabled={editing !== null} aria-label={`Delete PR ${r.pr_number}`}>Delete</button>
                      </>
                    )}
                  </td>
                </tr>
              ),
            )}
            {editing === "new" && editRow(rows.length + 1)}
            {!rows.length && editing !== "new" && (
              <tr>
                <td colSpan={6} className="pr-empty">No PRs yet. Click <b>+ Add PR</b> to record the first one.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
