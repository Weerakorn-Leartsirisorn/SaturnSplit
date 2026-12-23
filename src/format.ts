import { isDateOnly } from "../shared/dates";

export const SPLIT_COLORS = ["#4F46E5", "#0D9488", "#D97706", "#7C3AED", "#0284C7"];

export function splitColor(index: number): string {
  return SPLIT_COLORS[index % SPLIT_COLORS.length];
}

export function truncateKey(value: string, start = 4, end = 4): string {
  if (value.length <= start + end + 1) return value;
  return `${value.slice(0, start)}...${value.slice(-end)}`;
}

export function formatAmount(amount: string, asset: string): string {
  const numeric = Number(amount);
  const formatted = Number.isFinite(numeric)
    ? numeric.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : amount;
  return `${formatted} ${asset}`;
}

export function formatDate(iso: string): string {
  if (isDateOnly(iso)) {
    const [year, month, day] = iso.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatSettled(iso: string): string {
  const date = new Date(iso);
  const stamp = date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZoneName: "short",
  });
  return stamp.replace(",", "");
}

export function nextInvoiceNumber(existingIds: string[]): string {
  const year = 2026;
  let max = 41;
  for (const id of existingIds) {
    const match = /^INV-2026-(\d{4})$/.exec(id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `INV-${year}-${String(max + 1).padStart(4, "0")}`;
}
