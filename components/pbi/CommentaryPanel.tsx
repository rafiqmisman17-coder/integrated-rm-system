"use client";

import { useState, useTransition } from "react";
import { saveCommentMonth } from "@/app/actions";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Bolds RM amounts and tags PO / PM references so long notes scan quickly. Pure React elements, no HTML injection. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]\n]{1,40}\]|RM\s?[\d,]+(?:\.\d+)?\s?(?:k|K|mil|M)?\b)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\[[^\]]+\]$/.test(p) ? (
          <span key={i} className="cm-tag">{p.slice(1, -1)}</span>
        ) : /^RM/.test(p) ? (
          <b key={i} className="cm-rm">{p}</b>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function Note({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const [open, setOpen] = useState(lines.length <= 10);
  return (
    <div className={`cm-text ${open ? "" : "clamped"}`}>
      {lines.map((l, i) => {
        const t = l.trimEnd();
        if (!t.trim()) return <div key={i} className="cm-gap" />;
        const numbered = t.match(/^\s*(\d+\))\s(.*)$/);
        const head = (numbered && t.length <= 60) || (/^P\/S/i.test(t.trim()) && t.length <= 60);
        const bullet = /^\s*[-•]\s/.test(t);
        if (numbered && !head)
          return (
            <div key={i} className="cm-line cm-numbered">
              <b>{numbered[1]}</b> <Rich text={numbered[2]} />
            </div>
          );
        return (
          <div key={i} className={head ? "cm-head" : bullet ? "cm-bullet" : "cm-line"}>
            <Rich text={bullet ? t.replace(/^\s*[-•]\s/, "") : t} />
          </div>
        );
      })}
      {!open && (
        <button type="button" className="cm-more" onClick={() => setOpen(true)}>
          Show all ({lines.filter((l) => l.trim()).length} lines)
        </button>
      )}
    </div>
  );
}

export default function CommentaryPanel({ lineId, year, initial }: { lineId: number; year: number; initial: string[] }) {
  const [texts, setTexts] = useState(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  const open = (m: number) => {
    setEditing(m);
    setDraft(texts[m]);
    setMsg(null);
  };
  const save = () => {
    if (editing === null) return;
    const m = editing;
    start(async () => {
      const r = await saveCommentMonth(lineId, year, m + 1, draft);
      if (r?.error) setMsg({ error: r.error });
      else {
        setTexts((t) => t.map((v, i) => (i === m ? draft : v)));
        setEditing(null);
        setMsg({ ok: `${FULL[m]} saved.` });
      }
    });
  };

  const filled = texts.map((t, i) => ({ t, i })).filter((x) => x.t.trim());
  const empty = texts.map((t, i) => ({ t, i })).filter((x) => !x.t.trim());

  return (
    <section className="pbi-visual cm">
      <header>
        <div>
          <h3>Monthly commentary {year}</h3>
          <p>{filled.length ? `${filled.length} month${filled.length > 1 ? "s" : ""} with notes · tap Edit to change one` : "No notes yet · pick a month below to add one"}</p>
        </div>
      </header>
      {msg?.ok && <div className="alert ok" style={{ margin: "0 0 10px" }}>{msg.ok}</div>}
      {msg?.error && <div className="alert err" style={{ margin: "0 0 10px" }}>{msg.error}</div>}

      <div className="cm-list">
        {texts.map((t, i) => {
          const isEdit = editing === i;
          if (!t.trim() && !isEdit) return null;
          return (
            <article key={i} className={`cm-item ${isEdit ? "editing" : ""}`}>
              <div className="cm-month">
                <b>{MONTHS[i]}</b>
                <span>{year}</span>
              </div>
              <div className="cm-body">
                {isEdit ? (
                  <>
                    <textarea
                      autoFocus
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={Math.min(18, Math.max(5, draft.split("\n").length + 1))}
                      aria-label={`${FULL[i]} commentary`}
                      placeholder={"1) Big amount\n- [PO 7900000000] Item description - RM120k.\n2) Late posting:\n- ..."}
                    />
                    <div className="cm-actions">
                      <button type="button" className="primary" onClick={save} disabled={pending}>{pending ? "Saving…" : "Save"}</button>
                      <button type="button" onClick={() => setEditing(null)} disabled={pending}>Cancel</button>
                      {texts[i].trim() && (
                        <button type="button" className="link danger-link" onClick={() => setDraft("")} disabled={pending}>Clear text</button>
                      )}
                      <span className="small muted">Tip: start lines with “1)” for headings and “-” for points; [PO …] and RM amounts are highlighted.</span>
                    </div>
                  </>
                ) : (
                  <Note text={t} />
                )}
              </div>
              {!isEdit && (
                <button type="button" className="cm-edit" onClick={() => open(i)} disabled={editing !== null} aria-label={`Edit ${FULL[i]} commentary`}>
                  ✎ Edit
                </button>
              )}
            </article>
          );
        })}
      </div>

      {empty.some((e) => e.i !== editing) && (
        <div className="cm-add">
          <span>Add a note for</span>
          {empty
            .filter((e) => e.i !== editing)
            .map((e) => (
              <button key={e.i} type="button" onClick={() => open(e.i)} disabled={editing !== null}>+ {MONTHS[e.i]}</button>
            ))}
        </div>
      )}
    </section>
  );
}
