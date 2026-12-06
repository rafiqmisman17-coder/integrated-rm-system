import Link from "next/link";
import { rm0, pct } from "@/lib/format";

/** Ranked horizontal bars, one hue (magnitude). Each row links to the filtered entry list. */
export default function HBars({
  items,
  limit = 10,
  hrefFor,
}: {
  items: { label: string; value: number; key?: string }[];
  limit?: number;
  hrefFor?: (item: { label: string; key?: string }) => string | null;
}) {
  if (!items.length) return <div className="empty">No spend recorded for this year.</div>;
  const total = items.reduce((s, i) => s + i.value, 0);
  let shown = items.slice(0, limit);
  if (items.length > limit) {
    const rest = items.slice(limit).reduce((s, i) => s + i.value, 0);
    shown = [...shown, { label: `Other (${items.length - limit})`, value: rest }];
  }
  const max = Math.max(...shown.map((i) => i.value), 1);
  return (
    <div className="hbars">
      {shown.map((it) => {
        const href = hrefFor?.(it);
        const name = href ? <Link href={href}>{it.label}</Link> : it.label;
        return (
          <div className="hbar" key={it.label} title={`${it.label}: ${rm0(it.value)} (${pct(it.value / total, 1)} of total)`}>
            <div className="name">{name}</div>
            <div className="track">
              <div className="fill" style={{ width: `${Math.max(0.5, (it.value / max) * 78)}%` }} />
              <span className="val">{rm0(it.value)} · {pct(it.value / total)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
