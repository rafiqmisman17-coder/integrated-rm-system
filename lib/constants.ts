export const CATEGORIES = [
  "Spare Parts",
  "Repair Service",
  "Consumables",
  "Contract / AMC",
  "Fabrication",
  "Inspection & Testing",
  "Others",
] as const;

export const STATUSES = ["Pending", "PO Issued", "Invoiced", "Paid"] as const;

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const ORG_NAME = process.env.APP_ORG_NAME || "Theme Park Technical";

export const REVENUE_METRICS: [string, string][] = [
  ["overall_pp", "Overall PP"],
  ["overall_actual", "Overall Actual"],
  ["gswra_pp", "GSW R&A PP"],
  ["gswra_actual", "GSW R&A Actual"],
];

export const PR_STATUSES = ["Pending", "Approved", "Rejected", "Cancelled"] as const;
