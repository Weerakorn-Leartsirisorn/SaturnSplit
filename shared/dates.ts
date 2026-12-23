export const DEFAULT_DUE_DATE = "2026-12-30";

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateOnly(value: string): boolean {
  const match = DATE_ONLY.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day;
}

export function normalizeDueDate(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") return DEFAULT_DUE_DATE;
  if (!isDateOnly(trimmed)) {
    throw new Error("Due date must be a calendar date in YYYY-MM-DD format");
  }
  return trimmed;
}

export function serializeDateOnly(value: string | Date | null | undefined, fallback = DEFAULT_DUE_DATE): string {
  if (value == null || value === "") return fallback;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return fallback;
    const utcMidnight =
      value.getUTCHours() === 0 &&
      value.getUTCMinutes() === 0 &&
      value.getUTCSeconds() === 0 &&
      value.getUTCMilliseconds() === 0;
    const year = utcMidnight ? value.getUTCFullYear() : value.getFullYear();
    const month = (utcMidnight ? value.getUTCMonth() : value.getMonth()) + 1;
    const day = utcMidnight ? value.getUTCDate() : value.getDate();
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  if (match && isDateOnly(match[1])) return match[1];
  return fallback;
}
