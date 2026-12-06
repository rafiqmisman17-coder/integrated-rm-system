import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { listCategories, listEntries, listRides, listYears, type EntryFilters } from "@/lib/queries";
import { MONTHS, STATUSES } from "@/lib/constants";
import { fmtDate, rm } from "@/lib/format";
import StatusBadge from "@/components/StatusBadge";

const PAGE_SIZE = 50;

export default async function EntriesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const f: EntryFilters = {
    year: sp.year ?? "",
    month: sp.month ?? "",
    ride: sp.ride ?? "",
    category: sp.category ?? "",
    status: sp.status ?? "",
    q: (sp.q ?? "").trim(),
  };
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, count, total }, rides, cats, years] = await Promise.all([
    listEntries(f, page, PAGE_SIZE),
    listRides(),
    listCategories(),
    listYears(),
  ]);
  const qs = (extra: Record<string, string | number>) => {
    const p = new URLSearchParams();
    Object.entries({ ...f, ...extra }).forEach(([k, v]) => v !== "" && v !== undefined && p.set(k, String(v)));
    return p.toString();
  };
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const filtered = Object.values(f).some(Boolean);

  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Cost entries</h1>
          <div className="sub">
            {count} entr{count === 1 ? "y" : "ies"} · total <b>{rm(total)}</b>
            {filtered && " (filtered)"}
          </div>
        </div>
        <div className="row">
          <a className="btn" href={`/entries/export?${qs({})}`}>Export CSV</a>
          <Link className="btn primary" href="/entries/new">+ New entry</Link>
        </div>
      </div>

      <form className="card filters" method="get">
        <label className="f">Year
          <select name="year" defaultValue={f.year}>
            <option value="">All</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <label className="f">Month
          <select name="month" defaultValue={f.month}>
            <option value="">All</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </label>
        <label className="f">Ride / asset
          <select name="ride" defaultValue={f.ride}>
            <option value="">All</option>
            <option value="none">(No ride / General)</option>
            {rides.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="f">Category
          <select name="category" defaultValue={f.category}>
            <option value="">All</option>
            {cats.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="f">Status
          <select name="status" defaultValue={f.status}>
            <option value="">All</option>
            <option value="open">Not paid yet</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="f">Search
          <input type="search" name="q" defaultValue={f.q} placeholder="Description, vendor, PO, invoice…" />
        </label>
        <div className="row" style={{ gap: 6 }}>
          <button className="primary" type="submit">Filter</button>
          {filtered && <Link className="btn" href="/entries">Clear</Link>}
        </div>
      </form>

      <div className="tablewrap">
        {rows.length ? (
          <table>
            <thead>
              <tr>
                <th>Date</th><th>Ride / asset</th><th>Category</th><th>Description</th><th>Vendor</th>
                <th>PO / Invoice</th><th>Status</th><th className="num">Amount</th><th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDate(e.entry_date)}</td>
                  <td>{e.ride_name ?? <span className="muted">General</span>}</td>
                  <td>{e.category}</td>
                  <td className="desc">{e.description}{e.remarks && <div className="sub">{e.remarks}</div>}</td>
                  <td>{e.vendor}</td>
                  <td className="small">{e.po_number}{e.invoice_number && <div className="sub">{e.invoice_number}</div>}</td>
                  <td><StatusBadge status={e.status} /></td>
                  <td className="num">{rm(e.amount)}</td>
                  <td><Link href={`/entries/${e.id}`}>Edit</Link></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={7}>Total ({count} entries{pages > 1 ? `, all pages` : ""})</td>
                <td className="num">{rm(total)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        ) : (
          <div className="empty">
            No entries match. {filtered ? <Link href="/entries">Clear filters</Link> : <Link href="/entries/new">Add the first one</Link>}
          </div>
        )}
      </div>

      {pages > 1 && (
        <div className="pager">
          {page > 1 && <Link className="btn" href={`/entries?${qs({ page: page - 1 })}`}>← Prev</Link>}
          <span className="muted small">Page {page} of {pages}</span>
          {page < pages && <Link className="btn" href={`/entries?${qs({ page: page + 1 })}`}>Next →</Link>}
        </div>
      )}
    </div>
  );
}
