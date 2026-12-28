export function isValidDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidReportRange(start: unknown, end: unknown): start is string {
  if (!isValidDate(start) || !isValidDate(end) || start > end) return false;
  const days = (Date.parse(end + "T00:00:00.000Z") - Date.parse(start + "T00:00:00.000Z")) / 86_400_000 + 1;
  return days <= 366;
}

export function classKey(grade: string, className: string): string {
  return grade.trim() + "||" + className.trim();
}
