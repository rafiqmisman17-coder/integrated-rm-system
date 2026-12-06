"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, tx } from "@/lib/db";
import { checkPassword, endSession, passwordConfigured, requireAuth, startSession } from "@/lib/auth";
import { STATUSES } from "@/lib/constants";
import { parseAmount, parseDate, parseTable } from "@/lib/parse";
import { loadDemoData, removeDemoData } from "@/lib/demo";

export type FormState = { error?: string; ok?: string; details?: string[] } | undefined;

const str = (fd: FormData, k: string, max = 500) => String(fd.get(k) ?? "").trim().slice(0, max);

/* ---------- Login ---------- */

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  if (!passwordConfigured()) return { error: "APP_PASSWORD is not set on the server. Add it in Vercel → Settings → Environment Variables, then redeploy." };
  if (!checkPassword(String(fd.get("password") ?? ""))) {
    await new Promise((r) => setTimeout(r, 600));
    return { error: "Wrong password." };
  }
  await startSession();
  redirect("/");
}

export async function logout() {
  await endSession();
  redirect("/login");
}

/* ---------- Cost entries ---------- */

function readEntry(fd: FormData) {
  const date = parseDate(str(fd, "entry_date", 20));
  const amount = parseAmount(str(fd, "amount", 30));
  const category = str(fd, "category", 80);
  const status = str(fd, "status", 30);
  const rideRaw = str(fd, "ride_id", 12);
  const errors: string[] = [];
  if (!date) errors.push("Date is missing or invalid.");
  if (amount === null) errors.push("Amount must be a number.");
  if (!category) errors.push("Choose a category.");
  if (!(STATUSES as readonly string[]).includes(status)) errors.push("Choose a status.");
  return {
    errors,
    values: [
      date,
      rideRaw ? Number(rideRaw) : null,
      category,
      str(fd, "description", 500),
      str(fd, "vendor", 150),
      str(fd, "po_number", 60),
      str(fd, "invoice_number", 60),
      amount,
      status,
      str(fd, "remarks", 1000),
    ],
  };
}

export async function saveEntry(id: number | null, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const { errors, values } = readEntry(fd);
  if (errors.length) return { error: errors.join(" ") };
  if (id) {
    await q(
      `UPDATE cost_entries SET entry_date=$1, ride_id=$2, category=$3, description=$4, vendor=$5, po_number=$6,
              invoice_number=$7, amount=$8, status=$9, remarks=$10, is_demo=FALSE, updated_at=now() WHERE id=$11`,
      [...values, id],
    );
  } else {
    await q(
      `INSERT INTO cost_entries (entry_date, ride_id, category, description, vendor, po_number, invoice_number, amount, status, remarks)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      values,
    );
  }
  revalidatePath("/", "layout");
  if (fd.get("_next") === "new") redirect("/entries/new?saved=1");
  redirect("/entries");
}

export async function deleteEntry(id: number) {
  await requireAuth();
  await q(`DELETE FROM cost_entries WHERE id=$1`, [id]);
  revalidatePath("/", "layout");
  redirect("/entries");
}

/* ---------- Budget ---------- */

export async function saveBudgets(year: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const values: number[] = [];
  for (let m = 1; m <= 12; m++) {
    const raw = str(fd, `m${m}`, 30);
    const v = raw === "" ? 0 : parseAmount(raw);
    if (v === null || v < 0) return { error: `Month ${m}: enter a positive number.` };
    values.push(v);
  }
  await tx(async (run) => {
    for (let m = 1; m <= 12; m++) {
      await run(
        `INSERT INTO budgets (year, month, amount) VALUES ($1,$2,$3)
         ON CONFLICT (year, month) DO UPDATE SET amount = EXCLUDED.amount, is_demo = FALSE`,
        [year, m, values[m - 1]],
      );
    }
  });
  revalidatePath("/", "layout");
  return { ok: `Budget for ${year} saved.` };
}

/* ---------- Rides ---------- */

export async function addRide(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const name = str(fd, "name", 120);
  if (!name) return { error: "Enter a ride name." };
  const rows = await q(`INSERT INTO rides (name, zone) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING RETURNING id`, [
    name,
    str(fd, "zone", 60),
  ]);
  if (!rows.length) return { error: `“${name}” already exists.` };
  revalidatePath("/", "layout");
  return { ok: `Added ${name}.` };
}

export async function toggleRide(id: number) {
  await requireAuth();
  await q(`UPDATE rides SET active = NOT active WHERE id=$1`, [id]);
  revalidatePath("/rides");
}

export async function renameRide(id: number, _: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const name = str(fd, "name", 120);
  if (!name) return { error: "Name can't be empty." };
  try {
    await q(`UPDATE rides SET name=$1, zone=$2, is_demo=FALSE WHERE id=$3`, [name, str(fd, "zone", 60), id]);
  } catch {
    return { error: `Another ride is already called “${name}”.` };
  }
  revalidatePath("/", "layout");
  return { ok: "Saved." };
}

export async function deleteRide(id: number) {
  await requireAuth();
  await q(`DELETE FROM rides WHERE id=$1 AND NOT EXISTS (SELECT 1 FROM cost_entries WHERE ride_id=$1)`, [id]);
  revalidatePath("/rides");
}

/* ---------- Import (paste from Excel) ---------- */

const HEADER_ALIASES: Record<string, string[]> = {
  entry_date: ["date", "entry date", "invoice date", "tarikh"],
  ride: ["ride", "ride name", "attraction", "equipment", "asset"],
  category: ["category", "type", "cost type", "expense type"],
  description: ["description", "item", "details", "particulars", "desc"],
  vendor: ["vendor", "supplier", "contractor", "company"],
  po_number: ["po", "po no", "po no.", "po number", "po #"],
  invoice_number: ["invoice", "invoice no", "invoice no.", "invoice number", "inv no", "inv"],
  amount: ["amount", "amount (rm)", "cost", "cost (rm)", "total", "total (rm)", "rm", "value"],
  status: ["status"],
  remarks: ["remarks", "remark", "notes", "note", "comment"],
};

function mapHeader(h: string) {
  const k = h.trim().toLowerCase().replace(/\s+/g, " ");
  for (const [field, names] of Object.entries(HEADER_ALIASES)) if (names.includes(k)) return field;
  return null;
}

export async function importEntries(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  const mode = String(fd.get("mode") ?? "check");
  const createRides = fd.get("create_rides") === "on";
  const text = String(fd.get("data") ?? "");
  if (text.length > 2_000_000) return { error: "That paste is too large. Import a year at a time." };
  const table = parseTable(text);
  if (table.length < 2) return { error: "Paste a header row plus at least one data row." };

  const header = table[0].map(mapHeader);
  const idx = (f: string) => header.indexOf(f);
  const missing = ["entry_date", "amount"].filter((f) => idx(f) < 0);
  if (missing.length)
    return {
      error: `Couldn't find the ${missing.map((m) => (m === "entry_date" ? "Date" : "Amount")).join(" and ")} column. Header row seen: ${table[0].join(" | ")}`,
    };
  const ignored = table[0].filter((_, i) => header[i] === null);

  const rides = await q<{ id: number; name: string }>(`SELECT id, name FROM rides`);
  const rideByName = new Map(rides.map((r) => [r.name.toLowerCase(), r.id]));
  const get = (row: string[], f: string) => (idx(f) >= 0 ? (row[idx(f)] ?? "").trim() : "");

  const errors: string[] = [];
  const newRides = new Set<string>();
  const good: { row: string[]; date: string; amount: number }[] = [];
  table.slice(1).forEach((row, i) => {
    const line = i + 2;
    const date = parseDate(get(row, "entry_date"));
    const amount = parseAmount(get(row, "amount"));
    if (!date) return errors.push(`Row ${line}: date “${get(row, "entry_date")}” not recognised.`);
    if (amount === null) return errors.push(`Row ${line}: amount “${get(row, "amount")}” is not a number.`);
    const ride = get(row, "ride");
    if (ride && !rideByName.has(ride.toLowerCase())) newRides.add(ride);
    good.push({ row, date, amount });
  });

  if (newRides.size && !createRides)
    errors.push(`Unknown rides (tick “Create missing rides” or add them first): ${[...newRides].slice(0, 15).join(", ")}${newRides.size > 15 ? "…" : ""}`);

  const total = good.reduce((s, g) => s + g.amount, 0);
  const summary = `${good.length} valid row(s), total RM ${total.toLocaleString("en-MY", { minimumFractionDigits: 2 })}.${ignored.length ? ` Ignored columns: ${ignored.join(", ")}.` : ""}`;

  if (mode !== "import" || errors.length) {
    return errors.length
      ? { error: `${errors.length} problem(s) found — nothing imported. ${summary}`, details: errors.slice(0, 50) }
      : { ok: `Check passed: ${summary} Press Import to save.` };
  }

  await tx(async (run) => {
    for (const name of newRides) {
      const r = await run<{ id: number }>(
        `INSERT INTO rides (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
        [name],
      );
      rideByName.set(name.toLowerCase(), r[0].id);
    }
    for (const g of good) {
      const ride = get(g.row, "ride");
      const status = get(g.row, "status");
      const st = (STATUSES as readonly string[]).find((s) => s.toLowerCase() === status.toLowerCase()) ?? "Paid";
      await run(
        `INSERT INTO cost_entries (entry_date, ride_id, category, description, vendor, po_number, invoice_number, amount, status, remarks)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          g.date,
          ride ? rideByName.get(ride.toLowerCase()) ?? null : null,
          get(g.row, "category") || "Others",
          get(g.row, "description").slice(0, 500),
          get(g.row, "vendor").slice(0, 150),
          get(g.row, "po_number").slice(0, 60),
          get(g.row, "invoice_number").slice(0, 60),
          g.amount,
          st,
          get(g.row, "remarks").slice(0, 1000),
        ],
      );
    }
  });
  revalidatePath("/", "layout");
  return { ok: `Imported ${summary}${newRides.size ? ` Created ${newRides.size} new ride(s).` : ""}` };
}

/* ---------- Settings ---------- */

export async function loadDemo(_: FormState): Promise<FormState> {
  await requireAuth();
  const n = await loadDemoData();
  revalidatePath("/", "layout");
  return { ok: `Loaded ${n} demo entries, 10 demo rides and two years of demo budgets.` };
}

export async function clearDemo(_: FormState): Promise<FormState> {
  await requireAuth();
  await removeDemoData();
  revalidatePath("/", "layout");
  return { ok: "Demo data removed. Your own entries were not touched." };
}

export async function deleteEverything(_: FormState, fd: FormData): Promise<FormState> {
  await requireAuth();
  if (str(fd, "confirm", 20) !== "DELETE") return { error: "Type DELETE (in capitals) to confirm." };
  await tx(async (run) => {
    await run(`DELETE FROM cost_entries`);
    await run(`DELETE FROM budgets`);
    await run(`DELETE FROM rides`);
  });
  revalidatePath("/", "layout");
  return { ok: "All data deleted." };
}
