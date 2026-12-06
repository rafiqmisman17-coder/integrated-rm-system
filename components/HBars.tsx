import Link from "next/link";
import { rm0, pct } from "@/lib/format";

/** Ranked horizontal bars, one hue (magnitude). */
export default function HBars({ items, limit = 10 }: { items: { label: string; value: number; href?: string }[]; limit?: number }) {
  const list = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  if (!list.length) return <div className="empty">Nothing spent yet.</div>;
  const total = list.reduce((s, i) => s + i.value, 0);
  const shown = list.slice(0, limit);
  const max = shown[0].value;
  return (
    <div className="hbars">
      {shown.map((it) => (
        <div className="hbar" key={it.label} title={`${it.label}: ${rm0(it.value)} (${pct(it.value / total, 1)})`}>
          <div className="name">{it.href ? <Link href={it.href}>{it.label}</Link> : it.label}</div>
          <div className="track">
            <div className="fill" style={{ width: `${Math.max(0.5, (it.value / max) * 72)}%` }} />
            <span className="val">{rm0(it.value)} · {pct(it.value / total)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
