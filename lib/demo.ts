import { tx } from "./db";
import { currentYear, todayISO } from "./format";

// Fictional sample data — no real vendors, prices or rides.
const RIDES: [string, string][] = [
  ["Flying Coaster", "Zone A"],
  ["Drop Tower", "Zone A"],
  ["Spinning Coaster", "Zone B"],
  ["Log Flume", "Zone B"],
  ["Dark Ride", "Zone C"],
  ["Grand Carousel", "Zone C"],
  ["Observation Wheel", "Zone D"],
  ["Bumper Cars", "Zone D"],
  ["Swing Ride", "Zone A"],
  ["Kiddie Train", "Zone C"],
];

const VENDORS = [
  "Alpha Hydraulics Sdn Bhd",
  "Borneo Bearing Supply",
  "Citra Electrical Works",
  "Delta Motion Controls",
  "Everwell Fabrication",
  "Faber Safety Inspection",
  "Granite Industrial Parts",
  "Harmony Pneumatics",
];

const ITEMS: [string, string, number, number][] = [
  // category, description, min, max (RM)
  ["Spare Parts", "Wheel assembly replacement (road wheels)", 4000, 18000],
  ["Spare Parts", "Proximity sensor set", 600, 3200],
  ["Spare Parts", "Lap bar locking cylinder", 2500, 9000],
  ["Spare Parts", "Drive tyre set", 1800, 7500],
  ["Repair Service", "Gearbox overhaul", 8000, 26000],
  ["Repair Service", "Hydraulic pump repair (send-out)", 3500, 14000],
  ["Repair Service", "Motor rewinding", 2000, 9500],
  ["Repair Service", "PLC module repair", 1500, 7000],
  ["Consumables", "Grease & lubricants", 300, 1800],
  ["Consumables", "Filters and seals kit", 400, 2200],
  ["Contract / AMC", "Annual maintenance contract — monthly", 5000, 12000],
  ["Fabrication", "Platform handrail fabrication", 1200, 6500],
  ["Inspection & Testing", "NDT inspection (MPI/UT)", 2500, 9000],
  ["Others", "Crane rental for lift", 1500, 5000],
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export async function loadDemoData() {
  const y = currentYear();
  const r = rng(20261206);
  const today = todayISO();
  const nowIdx = y * 12 + Number(today.slice(5, 7));
  return tx(async (run) => {
    // Re-loading replaces the previous demo rows instead of doubling them.
    await run(`DELETE FROM cost_entries WHERE is_demo`);
    const rideIds: number[] = [];
    for (const [name, zone] of RIDES) {
      const rows = await run<{ id: number }>(
        `INSERT INTO rides (name, zone, is_demo) VALUES ($1,$2,TRUE)
         ON CONFLICT (name) DO UPDATE SET zone = rides.zone RETURNING id`,
        [name, zone],
      );
      rideIds.push(rows[0].id);
    }
    let n = 0;
    for (const year of [y - 1, y]) {
      for (let m = 1; m <= 12; m++) {
        await run(
          `INSERT INTO budgets (year, month, amount, is_demo) VALUES ($1,$2,$3,TRUE) ON CONFLICT DO NOTHING`,
          [year, m, year === y ? 120000 : 110000],
        );
        const count = 10 + Math.floor(r() * 9);
        for (let i = 0; i < count; i++) {
          const [cat, desc, lo, hi] = ITEMS[Math.floor(r() * ITEMS.length)];
          const amt = Math.round((lo + r() * (hi - lo)) * 100) / 100;
          const day = 1 + Math.floor(r() * 28);
          const ride = r() < 0.1 ? null : rideIds[Math.floor(r() * rideIds.length)];
          const vendor = VENDORS[Math.floor(r() * VENDORS.length)];
          const date = `${year}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          if (date > today) continue;
          const ageMonths = nowIdx - (year * 12 + m);
          const status =
            ageMonths > 2 ? "Paid" : ["Pending", "PO Issued", "Invoiced", "Paid"][Math.floor(r() * 4)];
          await run(
            `INSERT INTO cost_entries (entry_date, ride_id, category, description, vendor, po_number, invoice_number, amount, status, is_demo)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE)`,
            [
              date,
              ride,
              cat,
              desc,
              vendor,
              `PO${String(year).slice(2)}${String(m).padStart(2, "0")}${String(100 + i)}`,
              status === "Pending" || status === "PO Issued" ? "" : `INV-${Math.floor(10000 + r() * 89999)}`,
              amt,
              status,
            ],
          );
          n++;
        }
      }
    }
    return n;
  });
}

export async function removeDemoData() {
  return tx(async (run) => {
    await run(`DELETE FROM cost_entries WHERE is_demo`);
    await run(`DELETE FROM budgets WHERE is_demo`);
    await run(
      `DELETE FROM rides r WHERE r.is_demo AND NOT EXISTS (SELECT 1 FROM cost_entries e WHERE e.ride_id = r.id)`,
    );
  });
}
