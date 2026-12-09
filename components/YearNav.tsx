import Link from "next/link";

/** Year switcher in the Power BI tab style. */
export default function YearNav({ years, year, base, extra = "" }: { years: number[]; year: number; base: string; extra?: string }) {
  return (
    <div className="pbi-yeartabs">
      {years.map((y) => (
        <Link key={y} href={`${base}?year=${y}${extra}`} className={y === year ? "on" : ""}>
          FY{y}
        </Link>
      ))}
    </div>
  );
}
