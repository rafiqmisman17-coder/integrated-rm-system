"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions";
import type { Entry } from "@/lib/queries";
import { STATUSES } from "@/lib/constants";

type Props = {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  entry?: Entry | null;
  rides: { id: number; name: string; active: boolean }[];
  vendors: string[];
  categories: string[];
  today: string;
};

export default function EntryForm({ action, entry, rides, vendors, categories, today }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const e = entry;
  return (
    <form action={formAction} className="card">
      {state?.error && <div className="alert err">{state.error}</div>}
      <div className="formgrid">
        <label className="f">Date *
          <input type="date" name="entry_date" required defaultValue={e?.entry_date ?? today} />
        </label>
        <label className="f">Ride / asset
          <select name="ride_id" defaultValue={e?.ride_id ?? ""}>
            <option value="">(General / not ride-specific)</option>
            {rides
              .filter((r) => r.active || r.id === e?.ride_id)
              .map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        <label className="f">Category *
          <select name="category" required defaultValue={e?.category ?? ""}>
            <option value="" disabled>Choose…</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>

        <label className="f span2">Description
          <input type="text" name="description" defaultValue={e?.description} placeholder="e.g. Gearbox overhaul — main drive" maxLength={500} />
        </label>
        <label className="f">Amount (RM) *
          <input type="text" inputMode="decimal" name="amount" required defaultValue={e ? e.amount.toFixed(2) : ""} placeholder="0.00" />
        </label>

        <label className="f">Vendor
          <input type="text" name="vendor" list="vendors" defaultValue={e?.vendor} maxLength={150} />
          <datalist id="vendors">{vendors.map((v) => <option key={v} value={v} />)}</datalist>
        </label>
        <label className="f">PO number
          <input type="text" name="po_number" defaultValue={e?.po_number} maxLength={60} />
        </label>
        <label className="f">Invoice number
          <input type="text" name="invoice_number" defaultValue={e?.invoice_number} maxLength={60} />
        </label>

        <label className="f">Status *
          <select name="status" defaultValue={e?.status ?? "Pending"}>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="f span2">Remarks
          <input type="text" name="remarks" defaultValue={e?.remarks} maxLength={1000} />
        </label>
      </div>
      <div className="row" style={{ marginTop: 18 }}>
        <button className="primary" type="submit" name="_next" value="list" disabled={pending}>
          {pending ? "Saving…" : e ? "Save changes" : "Save entry"}
        </button>
        {!e && (
          <button type="submit" name="_next" value="new" disabled={pending}>Save &amp; add another</button>
        )}
      </div>
    </form>
  );
}
