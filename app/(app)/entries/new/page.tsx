import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { listCategories, listRides, listVendors } from "@/lib/queries";
import { saveEntry } from "@/app/actions";
import { todayISO } from "@/lib/format";
import EntryForm from "@/components/EntryForm";

export default async function NewEntryPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAuth();
  const sp = await searchParams;
  const [rides, vendors, categories] = await Promise.all([listRides(), listVendors(), listCategories()]);
  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>New cost entry</h1>
          <div className="sub"><Link href="/entries">← Back to entries</Link></div>
        </div>
      </div>
      {sp.saved && <div className="alert ok" style={{ margin: 0 }}>Saved. Add the next one below.</div>}
      <EntryForm key={sp.saved ? Date.now() : "new"} action={saveEntry.bind(null, null)} rides={rides} vendors={vendors} categories={categories} today={todayISO()} />
    </div>
  );
}
