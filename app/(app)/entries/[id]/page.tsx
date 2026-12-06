import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAuth } from "@/lib/auth";
import { getEntry, listCategories, listRides, listVendors } from "@/lib/queries";
import { deleteEntry, saveEntry } from "@/app/actions";
import { todayISO } from "@/lib/format";
import EntryForm from "@/components/EntryForm";
import ConfirmButton from "@/components/ConfirmButton";

export default async function EditEntryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAuth();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [entry, rides, vendors, categories] = await Promise.all([getEntry(id), listRides(), listVendors(), listCategories()]);
  if (!entry) notFound();
  return (
    <div className="stack">
      <div className="pagehead">
        <div>
          <h1>Edit entry #{entry.id}</h1>
          <div className="sub"><Link href="/entries">← Back to entries</Link></div>
        </div>
        <form action={deleteEntry.bind(null, id)}>
          <ConfirmButton className="danger" message="Delete this entry? This can't be undone.">Delete entry</ConfirmButton>
        </form>
      </div>
      <EntryForm action={saveEntry.bind(null, id)} entry={entry} rides={rides} vendors={vendors} categories={categories} today={todayISO()} />
    </div>
  );
}
