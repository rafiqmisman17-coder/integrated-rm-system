import Link from "next/link";

export default function YearNav({ years, year, base, extra = "" }: { years: number[]; year: number; base: string; extra?: string }) {
  return (
    <div className="row" style={{ gap: 6 }}>
      {years.map((y) => (
        <Link key={y} href={`${base}?year=${y}${extra}`} className={`btn ${y === year ? "primary" : ""}`} style={{ padding: "6px 12px" }}>
          {y}
        </Link>
      ))}
    </div>
  );
}
